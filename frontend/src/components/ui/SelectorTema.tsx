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
      className={`inline-flex min-h-11 items-center gap-2 rounded-[3px] px-3 text-base font-semibold text-tinta-suave transition-colors hover:bg-hoja hover:text-tinta focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-foco ${className}`}
    >
      <Icono aria-hidden className="h-5 w-5" />
      {oscuro ? TEXTOS.tema.usarClaro : TEXTOS.tema.usarOscuro}
    </button>
  );
}
