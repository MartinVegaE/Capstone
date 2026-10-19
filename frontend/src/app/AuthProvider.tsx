import { useCallback, useEffect, useState, type ReactNode } from "react";
import { http, getHttpErrorMessage, SESION_EXPIRADA } from "../lib/http";
import { queryClient } from "./queryClient";
import { AuthContext, type User } from "./auth";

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
    window.addEventListener(SESION_EXPIRADA, limpiarSesion);
    return () => window.removeEventListener(SESION_EXPIRADA, limpiarSesion);
  }, [limpiarSesion]);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const res = await http.post<{ user: User }>("/auth/login", { email, password });
      setUser(res.data.user);
    } catch (err) {
      throw new Error(getHttpErrorMessage(err));
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await http.post("/auth/logout");
    } finally {
      limpiarSesion();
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
