import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../../app/auth";
import { http, isHttpError } from "../../lib/http";
import { marcarMotivoSalida } from "../../lib/motivoSalida";

// Cierre de sesión por inactividad: 15 minutos, con aviso 1 minuto antes
const INACTIVITY_LIMIT_MS = 15 * 60 * 1000;
const WARNING_DURATION_MS = 60 * 1000;
const WARNING_DURATION_SECONDS = WARNING_DURATION_MS / 1000;
// Mientras haya actividad, avisamos al servidor cada 5 min para que no venza la
// sesión (que expira en el servidor tras SESSION_IDLE_MINUTES sin peticiones).
const KEEPALIVE_MS = 5 * 60 * 1000;
// Las pestañas comparten la actividad: trabajar en una evita que otra, olvidada,
// cierre la sesión de todas.
const CANAL_ACTIVIDAD = "fs-actividad";
const AVISO_ACTIVIDAD_MS = 5 * 1000;

const EVENTOS_ACTIVIDAD = [
  "mousemove",
  "mousedown",
  "keydown",
  "scroll",
  "touchstart",
] as const;

interface SessionTimeoutManagerProps {
  children: ReactNode;
}

export function SessionTimeoutManager({
  children,
}: SessionTimeoutManagerProps) {
  const { isAuthenticated, logout } = useAuth();

  const [showWarning, setShowWarning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const warningTimeoutRef = useRef<number | null>(null);
  const logoutTimeoutRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const lastKeepAliveRef = useRef(Date.now());
  const lastBroadcastRef = useRef(0);

  // Limpia todos los timers/intervalos
  const clearTimers = useCallback(() => {
    if (warningTimeoutRef.current !== null) {
      window.clearTimeout(warningTimeoutRef.current);
      warningTimeoutRef.current = null;
    }
    if (logoutTimeoutRef.current !== null) {
      window.clearTimeout(logoutTimeoutRef.current);
      logoutTimeoutRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  // Arranca los timers desde "ahora"
  const startTimers = useCallback(() => {
    clearTimers();

    // Aviso antes de cerrar la sesión, con contador regresivo visual
    warningTimeoutRef.current = window.setTimeout(() => {
      setShowWarning(true);
      setSecondsLeft(WARNING_DURATION_SECONDS);
      countdownIntervalRef.current = window.setInterval(() => {
        setSecondsLeft((prev) => Math.max(0, prev - 1));
      }, 1000);
    }, INACTIVITY_LIMIT_MS - WARNING_DURATION_MS);

    // Cierre de sesión definitivo
    logoutTimeoutRef.current = window.setTimeout(() => {
      setShowWarning(false);
      setSecondsLeft(0);
      clearTimers();
      marcarMotivoSalida("inactividad");
      void logout();
    }, INACTIVITY_LIMIT_MS);
  }, [clearTimers, logout]);

  // Reinicia la cuenta por actividad (en esta pestaña o en otra)
  const reiniciar = useCallback(() => {
    setShowWarning(false);
    setSecondsLeft(0);
    startTimers();
  }, [startTimers]);

  useEffect(() => {
    if (!isAuthenticated) {
      clearTimers();
      setShowWarning(false);
      setSecondsLeft(0);
      return;
    }

    const canal =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(CANAL_ACTIVIDAD)
        : null;
    canal?.addEventListener("message", reiniciar);

    startTimers();

    const handleActivity = () => {
      reiniciar();
      const ahora = Date.now();

      if (canal && ahora - lastBroadcastRef.current > AVISO_ACTIVIDAD_MS) {
        lastBroadcastRef.current = ahora;
        canal.postMessage("actividad");
      }

      if (ahora - lastKeepAliveRef.current > KEEPALIVE_MS) {
        lastKeepAliveRef.current = ahora;
        http.get("/auth/me").catch((err) => {
          if (isHttpError(err) && err.response?.status === 401) void logout();
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") handleActivity();
    };

    EVENTOS_ACTIVIDAD.forEach((event) =>
      window.addEventListener(event, handleActivity),
    );
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      EVENTOS_ACTIVIDAD.forEach((event) =>
        window.removeEventListener(event, handleActivity),
      );
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      canal?.close();
      clearTimers();
    };
  }, [isAuthenticated, logout, reiniciar, startTimers, clearTimers]);

  const handleLogoutNow = () => {
    setShowWarning(false);
    setSecondsLeft(0);
    clearTimers();
    marcarMotivoSalida("salida");
    void logout();
  };

  const progressPercent =
    secondsLeft > 0
      ? Math.max(
          0,
          Math.min(
            100,
            (secondsLeft / WARNING_DURATION_SECONDS) * 100,
          ),
        )
      : 0;

  return (
    <>
      {children}

      {showWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="aviso-inactividad-titulo"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
          >
            <h2 id="aviso-inactividad-titulo" className="text-base font-semibold text-slate-900">
              ¿Sigues ahí?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Por seguridad, tu sesión se cerrará automáticamente en{" "}
              <span className="font-semibold text-rose-600">
                {secondsLeft}s
              </span>{" "}
              por inactividad.
            </p>

            {/* Barra de progreso del contador */}
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-primario transition-[width] duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleLogoutNow}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cerrar sesión ahora
              </button>
              <button
                type="button"
                onClick={reiniciar}
                className="rounded-lg bg-primario px-3 py-1.5 text-xs font-medium text-blanco shadow-sm hover:bg-primario-hover"
              >
                Seguir conectado
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
