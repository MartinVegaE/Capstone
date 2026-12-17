import { useState, type FormEvent } from "react";
import { getHttpErrorMessage, http } from "../../lib/http";

// Igual que la política del backend (backend/passwords.js)
const MIN_PASSWORD = 12;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
}

export function CambiarPasswordDialog({ abierto, onCerrar }: Props) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(false);

  if (!abierto) return null;

  function cerrar() {
    setActual("");
    setNueva("");
    setConfirmar("");
    setError(null);
    setListo(false);
    onCerrar();
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (nueva.length < MIN_PASSWORD) {
      setError(`La nueva contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
      return;
    }
    if (nueva !== confirmar) {
      setError("Las contraseñas nuevas no coinciden.");
      return;
    }

    setGuardando(true);
    try {
      await http.post("/auth/cambiar-password", { actual, nueva });
      setListo(true);
    } catch (err) {
      setError(getHttpErrorMessage(err));
    } finally {
      setGuardando(false);
    }
  }

  const campo =
    "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cambiar-password-titulo"
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
      >
        <h2 id="cambiar-password-titulo" className="text-base font-semibold text-slate-900">
          Cambiar contraseña
        </h2>

        {listo ? (
          <>
            <p className="mt-2 text-sm text-slate-600">
              Tu contraseña se actualizó. Las sesiones abiertas en otros equipos se cerraron.
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={cerrar}
                className="rounded-lg bg-primario px-3 py-1.5 text-xs font-medium text-blanco shadow-sm hover:bg-primario-hover"
              >
                Listo
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={enviar} className="mt-3 space-y-3" noValidate>
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="password-actual" className="block text-xs font-medium text-slate-700">
                Contraseña actual
              </label>
              <input
                id="password-actual"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                className={campo}
              />
            </div>
            <div>
              <label htmlFor="password-nueva" className="block text-xs font-medium text-slate-700">
                Nueva contraseña
              </label>
              <input
                id="password-nueva"
                type="password"
                autoComplete="new-password"
                placeholder={`Mínimo ${MIN_PASSWORD} caracteres`}
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                className={campo}
              />
            </div>
            <div>
              <label htmlFor="password-confirmar" className="block text-xs font-medium text-slate-700">
                Confirmar nueva contraseña
              </label>
              <input
                id="password-confirmar"
                type="password"
                autoComplete="new-password"
                value={confirmar}
                onChange={(e) => setConfirmar(e.target.value)}
                className={campo}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={cerrar}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="rounded-lg bg-primario px-3 py-1.5 text-xs font-medium text-blanco shadow-sm hover:bg-primario-hover disabled:opacity-60"
              >
                {guardando ? "Guardando..." : "Cambiar contraseña"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
