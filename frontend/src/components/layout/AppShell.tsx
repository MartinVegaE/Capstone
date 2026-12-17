import { useState } from "react";
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  HardHat,
  House,
  KeyRound,
  LogOut,
  Menu,
  Package,
  Store,
  Undo2,
  UserCog,
  X,
  type LucideIcon,
} from "lucide-react";
import { ROLE_LABELS, useAuth } from "../../app/auth";
import { marcarMotivoSalida } from "../../lib/motivoSalida";
import { TEXTOS } from "../../textos";
import { SessionTimeoutManager } from "../session/SessionTimeoutManager";
import { CambiarPasswordDialog } from "../session/CambiarPasswordDialog";
import { SelectorTema } from "../ui/SelectorTema";
import { ErrorBoundary } from "./ErrorBoundary";

import fpLogo from "../../assets/fp-icon.png";

type Enlace = { to: string; label: string; icono: LucideIcon; corto?: string };

const M = TEXTOS.menu;

// Tareas del día a día: van primero en el menú y en la barra inferior del celular
const PRINCIPALES: Enlace[] = [
  { to: "/", label: M.inicio, icono: House },
  { to: "/productos", label: M.productos, icono: Package },
  { to: "/ingresos", label: M.recepciones, icono: ArrowDownToLine },
  { to: "/movimientos", label: M.salidas, icono: ArrowUpFromLine, corto: M.salidasCorto },
];

function secundarios(esAdmin: boolean): Enlace[] {
  return [
    { to: "/DevolucionesProveedor", label: M.devolucionesProveedor, icono: Undo2 },
    { to: "/centros-costo", label: M.obras, icono: HardHat },
    { to: "/proveedores", label: M.proveedores, icono: Store },
    ...(esAdmin ? [{ to: "/usuarios", label: M.usuarios, icono: UserCog }] : []),
  ];
}

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors ${
    isActive
      ? "bg-marca-50 font-semibold text-marca-700"
      : "text-tinta-suave hover:bg-slate-100 hover:text-tinta"
  }`;

function ListaEnlaces({ enlaces, alElegir }: { enlaces: Enlace[]; alElegir?: () => void }) {
  return (
    <ul className="space-y-1">
      {enlaces.map(({ to, label, icono: Icono }) => (
        <li key={to}>
          <NavLink to={to} end={to === "/"} className={claseEnlace} onClick={alElegir}>
            <Icono aria-hidden className="h-5 w-5 shrink-0" />
            {label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function Marca() {
  return (
    <div className="flex items-center gap-3">
      <img src={fpLogo} alt="" className="h-9 w-9 shrink-0" />
      <div className="leading-tight">
        <div className="font-titulo text-lg font-bold text-tinta">{TEXTOS.empresa}</div>
        <div className="text-xs text-tinta-suave">{TEXTOS.sistema}</div>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [claveAbierta, setClaveAbierta] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);

  const esAdmin = user?.role === "ADMIN";
  const otros = secundarios(esAdmin);
  // "Más" se marca activo cuando la pantalla actual no está en la barra inferior
  const enMas = otros.some((e) => pathname.startsWith(e.to));

  const salir = () => {
    marcarMotivoSalida("salida");
    void logout();
  };

  const cuenta = user && (
    <div className="space-y-1">
      <div className="px-3 pb-2">
        <div className="truncate text-sm font-semibold text-tinta" title={user.email}>
          {user.email}
        </div>
        <div className="text-xs text-tinta-suave">{ROLE_LABELS[user.role] ?? user.role}</div>
      </div>
      <button
        type="button"
        onClick={() => {
          setMasAbierto(false);
          setClaveAbierta(true);
        }}
        className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm text-tinta-suave hover:bg-slate-100 hover:text-tinta"
      >
        <KeyRound aria-hidden className="h-5 w-5" />
        {M.cambiarClave}
      </button>
      <SelectorTema className="w-full" />
      <button
        type="button"
        onClick={salir}
        className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm text-tinta-suave hover:bg-slate-100 hover:text-tinta"
      >
        <LogOut aria-hidden className="h-5 w-5" />
        {M.cerrarSesion}
      </button>
    </div>
  );

  return (
    <SessionTimeoutManager>
      <div className="flex min-h-screen bg-fondo">
        {/* Menú lateral (computador y tablet horizontal) */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-borde bg-hoja md:flex">
          <div className="border-b border-borde px-4 py-4">
            <Marca />
          </div>
          <nav aria-label={M.navegacion} className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
            <ListaEnlaces enlaces={PRINCIPALES} />
            <div className="h-px bg-borde" />
            <ListaEnlaces enlaces={otros} />
          </nav>
          <div className="border-t border-borde px-3 py-3">{cuenta}</div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Barra superior (celular) */}
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-borde bg-hoja px-4 py-2 md:hidden">
            <Marca />
          </header>

          <main className="flex-1 px-3 pt-3 pb-28 sm:px-4 md:px-6 md:py-6">
            <div className="mx-auto w-full max-w-7xl rounded-lg border border-borde bg-hoja p-3 shadow-sm sm:p-4 md:p-6">
              <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
            </div>
          </main>
        </div>

        {/* Barra inferior (celular): las 4 tareas principales y "Más" */}
        <nav
          aria-label={M.navegacion}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-borde bg-hoja pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul className="grid grid-cols-5">
            {PRINCIPALES.map(({ to, label, corto, icono: Icono }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) =>
                    `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-xs ${
                      isActive ? "font-semibold text-marca-700" : "text-tinta-suave"
                    }`
                  }
                >
                  <Icono aria-hidden className="h-6 w-6" />
                  {corto ?? label}
                </NavLink>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => setMasAbierto(true)}
                aria-label={M.abrirMenu}
                className={`flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 text-xs ${
                  enMas ? "font-semibold text-marca-700" : "text-tinta-suave"
                }`}
              >
                <Menu aria-hidden className="h-6 w-6" />
                {M.mas}
              </button>
            </li>
          </ul>
        </nav>

        {/* Hoja "Más" (celular) */}
        <Dialog open={masAbierto} onClose={() => setMasAbierto(false)} className="relative z-50 md:hidden">
          <div className="fixed inset-0 bg-black/50" aria-hidden />
          <div className="fixed inset-x-0 bottom-0">
            <DialogPanel className="max-h-[85vh] overflow-y-auto rounded-t-xl border-t border-borde bg-hoja px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <div className="mb-2 flex items-center justify-between px-3">
                <DialogTitle className="font-titulo text-xl font-bold text-tinta">{M.mas}</DialogTitle>
                <button
                  type="button"
                  onClick={() => setMasAbierto(false)}
                  aria-label={M.cerrarMenu}
                  className="flex h-11 w-11 items-center justify-center rounded-md text-tinta-suave hover:bg-slate-100"
                >
                  <X aria-hidden className="h-6 w-6" />
                </button>
              </div>
              <nav aria-label={M.navegacion}>
                <ListaEnlaces enlaces={otros} alElegir={() => setMasAbierto(false)} />
              </nav>
              <div className="my-3 h-px bg-borde" />
              {cuenta}
            </DialogPanel>
          </div>
        </Dialog>

        <CambiarPasswordDialog abierto={claveAbierta} onCerrar={() => setClaveAbierta(false)} />
      </div>
    </SessionTimeoutManager>
  );
}
