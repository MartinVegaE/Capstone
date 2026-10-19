import axios from "axios";
import type {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
} from "axios";
import { API_URL } from "./config";

// Evento que se emite cuando el servidor rechaza la sesión (expirada o revocada)
export const SESION_EXPIRADA = "fs:sesion-expirada";

const http: AxiosInstance = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  // La sesión viaja en una cookie httpOnly
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

http.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: AxiosError) => {
    const url = error.config?.url ?? "";
    const esConsultaDeSesion = url.startsWith("/auth/");
    if (error.response?.status === 401 && !esConsultaDeSesion) {
      window.dispatchEvent(new Event(SESION_EXPIRADA));
    }
    return Promise.reject(error);
  }
);

// Helpers
export async function httpGet<T>(
  url: string,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await http.get<T>(url, config);
  return response.data;
}

export async function httpPost<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await http.post<T>(url, body, config);
  return response.data;
}

export async function httpPut<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await http.put<T>(url, body, config);
  return response.data;
}

export async function httpDelete<T>(
  url: string,
  config?: AxiosRequestConfig
): Promise<T> {
  const response = await http.delete<T>(url, config);
  return response.data;
}

export function isHttpError(error: unknown): error is AxiosError {
  return axios.isAxiosError(error);
}

export function getHttpErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as { error?: unknown; message?: unknown } | undefined;

    // El backend responde { error: "..." }
    if (typeof data?.error === "string") return data.error;
    if (typeof data?.message === "string") return data.message;

    if (!error.response || error.code === "ECONNABORTED") {
      return "No se pudo contactar con el servidor. Intenta nuevamente.";
    }

    if (status === 400) return "Solicitud inválida.";
    if (status === 401) return "Tu sesión no es válida. Inicia sesión nuevamente.";
    if (status === 403) return "No tienes permisos para realizar esta acción.";
    if (status === 429) return "Demasiados intentos. Espera unos minutos.";
    if (status === 404) return "Recurso no encontrado.";
    if (status && status >= 500)
      return "Error interno del servidor. Intenta más tarde.";

    return "Ocurrió un error al comunicarse con el servidor.";
  }

  return "Ocurrió un error inesperado.";
}

// exports con nombre
export { http };

// ⬇⬇⬇ ESTE ES EL NUEVO
// export default para que import http from "../lib/http" funcione
export default http;
