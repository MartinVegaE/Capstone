import { useCallback, useEffect, useState } from "react";

// Tema claro u oscuro. Mientras el usuario no elija, se sigue al sistema
// operativo; al elegir, se guarda en este navegador. El CSS lee data-theme.
export type Tema = "claro" | "oscuro";

const CLAVE = "fs-tema";

function consultaOscuro(): MediaQueryList | null {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;
}

function temaGuardado(): Tema | null {
  try {
    const valor = localStorage.getItem(CLAVE);
    return valor === "claro" || valor === "oscuro" ? valor : null;
  } catch {
    return null;
  }
}

function marcarDocumento(tema: Tema) {
  document.documentElement.dataset.theme = tema === "oscuro" ? "dark" : "light";
}

function temaActual(): Tema {
  return temaGuardado() ?? (consultaOscuro()?.matches ? "oscuro" : "claro");
}

// Se llama antes de montar React, para no mostrar un tema y luego el otro
export function aplicarTemaGuardado() {
  marcarDocumento(temaActual());
}

export function useTema() {
  const [tema, setTema] = useState<Tema>(temaActual);

  // Sin elección guardada, acompaña los cambios del sistema operativo
  useEffect(() => {
    const consulta = consultaOscuro();
    if (!consulta) return;
    const alCambiar = () => {
      if (temaGuardado()) return;
      const nuevo: Tema = consulta.matches ? "oscuro" : "claro";
      marcarDocumento(nuevo);
      setTema(nuevo);
    };
    consulta.addEventListener("change", alCambiar);
    return () => consulta.removeEventListener("change", alCambiar);
  }, []);

  const cambiar = useCallback((nuevo: Tema) => {
    marcarDocumento(nuevo);
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch {
      // Sin almacenamiento (modo privado): el tema dura hasta recargar
    }
    setTema(nuevo);
  }, []);

  return { tema, cambiar };
}
