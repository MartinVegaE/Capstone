// src/pages/RetornosProyecto.tsx
import React, { useEffect, useState } from "react";
import { http, getHttpErrorMessage } from "../lib/http";
import { usePuedeEscribir } from "../app/auth";

// Tipos para el listado
interface MovimientoItem {
  sku: string;
  nombre: string;
  cantidad: number;
  costoUnitario?: number;
}

interface MovimientoRetorno {
  id: number;
  fecha: string;
  proyecto: string;
  documento: string;
  observacion: string;
  items: MovimientoItem[];
}

interface Proyecto {
  id: number;
  nombre: string;
}

// Fila del formulario
interface RetornoItemForm {
  sku: string;
  cantidad: string;
}

const RetornosProyectoPage: React.FC = () => {
  const puedeEscribir = usePuedeEscribir();
  const [loadingList, setLoadingList] = useState(false);
  const [retornos, setRetornos] = useState<MovimientoRetorno[]>([]);
  const [total, setTotal] = useState(0);

  const [openForm, setOpenForm] = useState(false);

  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [proyectoId, setProyectoId] = useState<string>("");
  const [documento, setDocumento] = useState("");
  const [observacion, setObservacion] = useState("");
  const [items, setItems] = useState<RetornoItemForm[]>([
    { sku: "", cantidad: "" },
  ]);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // ==========================
  // Cargar proyectos y retornos
  // ==========================

  async function loadProyectos() {
    try {
      const { data } = await http.get<Proyecto[]>("/proyectos");
      setProyectos(data);
    } catch (e) {
      setErrorMsg(getHttpErrorMessage(e));
    }
  }

  async function loadRetornos() {
    try {
      setLoadingList(true);
      const { data: json } = await http.get<{ data: MovimientoRetorno[]; total: number }>(
        "/proyectos/movimientos",
        { params: { tipo: "RETORNO", page: 1, pageSize: 20 } }
      );
      setRetornos(json.data ?? []);
      setTotal(json.total ?? 0);
    } catch (e) {
      setErrorMsg(getHttpErrorMessage(e));
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    loadProyectos();
    loadRetornos();
  }, []);

  // ==========================
  // Helpers del formulario
  // ==========================

  function handleItemChange(
    index: number,
    field: keyof RetornoItemForm,
    value: string
  ) {
    setItems((prev) =>
      prev.map((it, i) => (i === index ? { ...it, [field]: value } : it))
    );
  }

  function addItemRow() {
    setItems((prev) => [...prev, { sku: "", cantidad: "" }]);
  }

  function removeItemRow(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function resetForm() {
    setProyectoId("");
    setDocumento("");
    setObservacion("");
    setItems([{ sku: "", cantidad: "" }]);
    setErrorMsg(null);
  }

  // ==========================
  // Guardar retorno
  // ==========================

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!proyectoId) {
      setErrorMsg("Elige la obra.");
      return;
    }

    const payload = {
      proyectoId: Number(proyectoId),
      documento: documento.trim() || undefined,
      observacion: observacion.trim() || undefined,
      items: items
        .map((it) => ({
          sku: it.sku.trim(),
          cantidad: Number(it.cantidad),
        }))
        .filter(
          (it) =>
            it.sku !== "" &&
            Number.isFinite(it.cantidad) &&
            it.cantidad > 0
        ),
    };

    if (payload.items.length === 0) {
      setErrorMsg("Agrega al menos un producto con una cantidad mayor a 0.");
      return;
    }

    try {
      setSaving(true);
      await http.post("/proyectos/retornos", payload);
      await loadRetornos();
      resetForm();
      setOpenForm(false);
    } catch (e) {
      setErrorMsg(getHttpErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  // ==========================
  // Render
  // ==========================

  return (
    <div className="space-y-6">
      {/* Encabezado + botón */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Devoluciones desde obra
          </h2>
          <p className="text-sm text-slate-500">
            Registra el material que vuelve desde las obras a bodega y
            revisa el historial de retornos.
          </p>
        </div>

        {puedeEscribir && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setOpenForm(true);
            }}
            className="inline-flex items-center justify-center rounded-full bg-primario px-4 py-2 text-sm font-medium text-blanco shadow-sm hover:bg-primario-hover"
          >
            + Nueva devolución desde obra
          </button>
        )}
      </div>

      {/* Formulario (panel) */}
      {openForm && puedeEscribir && (
        <div className="rounded-2xl border border-marca-100 bg-marca-50/60 p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-marca-900">
                Nueva devolución desde obra
              </h3>
              <p className="text-xs text-marca-700">
                Elige la obra y los productos que vuelven a bodega.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setOpenForm(false);
              }}
              className="text-xs font-medium text-marca-800 hover:text-marca-900"
            >
              Cerrar
            </button>
          </div>

          {errorMsg && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Datos generales */}
            <div className="grid gap-3 md:grid-cols-3">
              <div className="md:col-span-1">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Obra
                </label>
                <select
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                  value={proyectoId}
                  onChange={(e) => setProyectoId(e.target.value)}
                >
                  <option value="">Elegir obra…</option>
                  {proyectos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Número de documento
                </label>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                  placeholder="Guía, nota, etc."
                  value={documento}
                  onChange={(e) => setDocumento(e.target.value)}
                />
              </div>

              <div className="md:col-span-1">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Observación (opcional)
                </label>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                  placeholder="Motivo del retorno…"
                  value={observacion}
                  onChange={(e) => setObservacion(e.target.value)}
                />
              </div>
            </div>

            {/* Ítems */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Productos que vuelven
                </h4>
                <button
                  type="button"
                  onClick={addItemRow}
                  className="text-xs font-medium text-marca-700 hover:text-marca-900"
                >
                  + Agregar otro producto
                </button>
              </div>

              <div className="space-y-2">
                {items.map((it, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 md:grid-cols-[1fr,120px,auto]"
                  >
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-medium text-slate-600">
                        Código
                      </label>
                      <input
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                        placeholder="Ej: EXT-0001"
                        value={it.sku}
                        onChange={(e) =>
                          handleItemChange(idx, "sku", e.target.value)
                        }
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-medium text-slate-600">
                        Cantidad
                      </label>
                      <input
                        type="number"
                        min={1}
                        className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                        value={it.cantidad}
                        onChange={(e) =>
                          handleItemChange(idx, "cantidad", e.target.value)
                        }
                      />
                    </div>

                    <div className="flex items-end justify-end">
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          className="text-xs font-medium text-red-500 hover:text-red-700"
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Acciones */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setOpenForm(false);
                }}
                className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-primario px-4 py-1.5 text-xs font-medium text-blanco shadow-sm hover:bg-primario-hover disabled:opacity-60"
              >
                {saving ? "Guardando..." : "Registrar retorno"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Listado de retornos */}
      <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Últimos retornos ({total})
          </h3>
          {loadingList && (
            <span className="text-xs text-slate-500">
              Cargando movimientos...
            </span>
          )}
        </div>

        {retornos.length === 0 ? (
          <p className="text-sm text-slate-500">
            Aún no hay retornos registrados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2">Fecha</th>
                  <th className="px-2 py-2">Obra</th>
                  <th className="px-2 py-2">Documento</th>
                  <th className="px-2 py-2">Observación</th>
                  <th className="px-2 py-2">Ítems</th>
                </tr>
              </thead>
              <tbody>
                {retornos.map((m) => (
                  <tr key={m.id} className="border-b border-slate-100">
                    <td className="px-2 py-2 text-xs text-slate-600">
                      {new Date(m.fecha).toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" })}
                    </td>
                    <td className="px-2 py-2 text-sm text-slate-800">
                      {m.proyecto}
                    </td>
                    <td className="px-2 py-2 text-sm text-slate-700">
                      {m.documento || "—"}
                    </td>
                    <td className="px-2 py-2 text-xs text-slate-600">
                      {m.observacion || "—"}
                    </td>
                    <td className="px-2 py-2 text-xs text-slate-700">
                      {m.items.map((it, idx) => (
                        <div key={idx}>
                          <span className="font-medium">{it.sku}</span>
                          {` · `}
                          <span>{it.nombre}</span>
                          {` · `}
                          <span>{it.cantidad} u.</span>
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default RetornosProyectoPage;
