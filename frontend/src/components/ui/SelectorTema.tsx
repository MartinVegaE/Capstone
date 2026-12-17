import { Moon, Sun } from "lucide-react";
import { useTema } from "../../app/tema";
import { TEXTOS } from "../../textos";

// Botón para pasar de tema claro a oscuro y al revés
export function SelectorTema({ className = "" }: { className?: string }) {
  const { tema, cambiar } = useTema();
  const oscuro = tema === "oscuro";
  const Icono = oscuro ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={() => cambiar(oscuro ? "claro" : "oscuro")}
      className={`inline-flex min-h-11 items-center gap-3 rounded-md px-3 text-sm text-tinta-suave transition-colors hover:bg-slate-100 hover:text-tinta ${className}`}
    >
      <Icono aria-hidden className="h-5 w-5" />
      {oscuro ? TEXTOS.tema.usarClaro : TEXTOS.tema.usarOscuro}
    </button>
  );
}
