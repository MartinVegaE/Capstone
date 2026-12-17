import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronRight,
  Search,
  TriangleAlert,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useAuth, usePuedeEscribir } from "../app/auth";
import { http } from "../lib/http";
import { TEXTOS } from "../textos";

const T = TEXTOS.inicio;

type ProductoResumen = {
  id: number;
  sku: string;
  nombre: string;
  stock: number;
  stockMinimo?: number | null;
};

type Tarea = { to: string; titulo: string; detalle: string; icono: LucideIcon };

const TAREAS_ESCRITURA: Tarea[] = [
  { to: "/ingresos?nuevo=1", titulo: T.recibir, detalle: T.recibirDetalle, icono: ArrowDownToLine },
  { to: "/movimientos?nuevo=salida", titulo: T.sacar, detalle: T.sacarDetalle, icono: ArrowUpFromLine },
  { to: "/movimientos?nuevo=retorno", titulo: T.devolver, detalle: T.devolverDetalle, icono: Undo2 },
  { to: "/productos", titulo: T.buscar, detalle: T.buscarDetalle, icono: Search },
];

const TAREAS_LECTURA: Tarea[] = [
  { to: "/productos", titulo: T.buscar, detalle: T.buscarDetalle, icono: Search },
  { to: "/movimientos", titulo: T.verSalidas, detalle: T.verSalidasDetalle, icono: ArrowUpFromLine },
];

// Productos cuyo stock llegó a su mínimo o menos, primero los más urgentes
function stockBajo(productos: ProductoResumen[]): ProductoResumen[] {
  return productos
    .filter((p) => (p.stockMinimo ?? 0) > 0 && p.stock <= (p.stockMinimo ?? 0))
    .sort((a, b) => a.stock / (a.stockMinimo || 1) - b.stock / (b.stockMinimo || 1));
}

const fechaHoy = () =>
  new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

export default function DashboardPage() {
  const { user } = useAuth();
  const puedeEscribir = usePuedeEscribir();
  const tareas = puedeEscribir ? TAREAS_ESCRITURA : TAREAS_LECTURA;

  // Clave bajo ["productos"]: se actualiza sola cuando cambia el inventario
  const { data, isLoading, isError } = useQuery({
    queryKey: ["productos", "inicio-stock-bajo"],
    queryFn: async () => stockBajo((await http.get<ProductoResumen[]>("/productos")).data),
  });

  const nombre = user?.email.split("@")[0] ?? "";
  const hoy = fechaHoy();

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-tinta-suave first-letter:uppercase">{hoy}</p>
        <h1 className="mt-1 font-titulo text-3xl font-bold text-tinta">
          {T.saludo}, {nombre}
        </h1>
      </header>

      <section aria-labelledby="inicio-tareas">
        <h2 id="inicio-tareas" className="mb-3 text-xl font-bold text-tinta">
          {T.pregunta}
        </h2>
        <ul className={`grid gap-3 sm:grid-cols-2 ${tareas.length > 2 ? "2xl:grid-cols-4" : ""}`}>
          {tareas.map(({ to, titulo, detalle, icono: Icono }) => (
            <li key={to}>
              <Link
                to={to}
                className="group flex h-full min-h-24 items-center gap-4 rounded-lg border border-borde bg-hoja p-4 shadow-sm transition-colors hover:border-marca-500 hover:bg-marca-50"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-primario text-blanco">
                  <Icono aria-hidden className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-tinta">{titulo}</span>
                  <span className="block text-sm text-tinta-suave">{detalle}</span>
                </span>
                <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-tinta-suave group-hover:text-marca-700" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="inicio-stock">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="inicio-stock" className="text-xl font-bold text-tinta">
            {T.stockBajo}
            {data && data.length > 0 && <span className="text-tinta-suave"> ({data.length})</span>}
          </h2>
          <Link to="/productos" className="text-sm font-semibold text-marca-700 underline-offset-4 hover:underline">
            {T.verTodos}
          </Link>
        </div>

        {isLoading && <p className="text-sm text-tinta-suave">{T.stockBajoCargando}</p>}
        {isError && <p className="text-sm text-red-700">{T.stockBajoError}</p>}
        {data && data.length === 0 && (
          <p className="rounded-lg border border-borde bg-hoja px-4 py-3 text-sm text-tinta-suave">{T.stockBajoNada}</p>
        )}

        {data && data.length > 0 && (
          <ul className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-hoja">
            {data.slice(0, 8).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-tinta">{p.nombre}</div>
                  <div className="text-sm text-tinta-suave">{p.sku}</div>
                </div>
                <div className="text-sm text-tinta">
                  {T.quedan} <strong>{p.stock}</strong>{" "}
                  <span className="text-tinta-suave">
                    ({T.minimo} {p.stockMinimo})
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                  <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
                  {T.stockBajoEtiqueta}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
