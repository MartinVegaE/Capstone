import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { http, SESION_EXPIRADA } from "../lib/http";
import { queryClient } from "./queryClient";
import { AuthContext, type User } from "./auth";
import { marcarMotivoSalida } from "../lib/motivoSalida";

// La sesión vive en una cookie httpOnly que el navegador envía solo; aquí solo
// guardamos en memoria qué usuario devolvió el servidor.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const limpiarSesion = useCallback(() => {
    setUser(null);
    // Evita que el próximo usuario vea datos cacheados del anterior
    queryClient.clear();
  }, []);

  // Al cargar la app, preguntamos al servidor si hay una sesión activa
  useEffect(() => {
    http
      .get<{ user: User }>("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // El cliente HTTP avisa cuando el servidor rechaza la sesión (expiró o fue revocada)
  useEffect(() => {
    const alExpirar = () => {
      marcarMotivoSalida("expirada");
      limpiarSesion();
    };
    window.addEventListener(SESION_EXPIRADA, alExpirar);
    return () => window.removeEventListener(SESION_EXPIRADA, alExpirar);
  }, [limpiarSesion]);

  // Las demás pestañas se enteran al instante de un login o logout
  const canalRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const canal = new BroadcastChannel("fs-sesion");
    canalRef.current = canal;
    canal.onmessage = (e: MessageEvent) => {
      if (e.data === "logout") {
        limpiarSesion();
      } else if (e.data === "login") {
        http
          .get<{ user: User }>("/auth/me")
          .then((res) => setUser(res.data.user))
          .catch(() => setUser(null));
      }
    };
    return () => {
      canal.close();
      canalRef.current = null;
    };
  }, [limpiarSesion]);

  const login = useCallback(async (email: string, password: string) => {
    // Los errores se propagan tal cual: el login distingue credenciales, bloqueo y conexión
    const res = await http.post<{ user: User }>("/auth/login", { email, password });
    setUser(res.data.user);
    canalRef.current?.postMessage("login");
  }, []);

  const logout = useCallback(async () => {
    try {
      await http.post("/auth/logout");
    } finally {
      limpiarSesion();
      canalRef.current?.postMessage("logout");
    }
  }, [limpiarSesion]);

  return (
    <AuthContext.Provider
      value={{ user, loading, isAuthenticated: !!user, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}
