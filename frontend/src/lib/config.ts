// URL base de la API. Se configura con VITE_API_URL en frontend/.env (ver .env.example).
export const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:4000"
).replace(/\/+$/, "");
