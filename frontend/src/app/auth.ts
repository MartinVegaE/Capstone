import { createContext, useContext } from "react";

export type UserRole = "ADMIN" | "WAREHOUSE" | "DRIVER" | "SUPERVISOR";

export interface User {
  id: number;
  email: string;
  role: UserRole;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Administrador",
  WAREHOUSE: "Bodeguero",
  DRIVER: "Chofer",
  SUPERVISOR: "Supervisor",
};

// Roles que pueden crear, editar o eliminar (el backend aplica la misma regla)
export const ROLES_ESCRITURA: UserRole[] = ["ADMIN", "WAREHOUSE"];

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  }
  return ctx;
}

// true si el usuario puede crear, editar o eliminar (para mostrar u ocultar acciones)
export function usePuedeEscribir(): boolean {
  const { user } = useAuth();
  return !!user && ROLES_ESCRITURA.includes(user.role);
}
