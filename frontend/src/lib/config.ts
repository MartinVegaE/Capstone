// URL base de la API. Por defecto "/api" en el mismo origen que el frontend:
// en desarrollo lo redirige el proxy de Vite y en producción el servidor web (nginx).
// Así la cookie de sesión funciona sin CORS.
export const API_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

// Construye la URL de un endpoint conservando el prefijo de API_URL
export function apiUrl(path: string, params?: Record<string, string>): string {
  const query = params ? `?${new URLSearchParams(params)}` : "";
  return `${API_URL}${path}${query}`;
}
