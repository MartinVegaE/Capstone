// src/pages/Proveedores.tsx
import { X } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { http, getHttpErrorMessage } from "../lib/http";
import { usePuedeEscribir } from "../app/auth";

interface Proveedor {
  id: number;
  nombre: string;
  rut: string | null;
  email: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
}

interface ProveedorForm {
  nombre: string;
  rut: string;
  email: string;
  telefono: string;
  direccion: string;
  activo: boolean;
}

const emptyForm: ProveedorForm = {
  nombre: "",
  rut: "",
  email: "",
  telefono: "",
  direccion: "",
  activo: true,
};

const ProveedoresPage: React.FC = () => {
  const puedeEscribir = usePuedeEscribir();
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [mostrarInactivos, setMostrarInactivos] = useState(false);

  const [openForm, setOpenForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ProveedorForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // ==========================
  // Cargar proveedores
  // ==========================

  async function loadProveedores() {
    try {
      setLoading(true);
      const { data } = await http.get<Proveedor[]>("/proveedores", {
        params: mostrarInactivos ? { incluirInactivos: 1 } : undefined,
      });
      setProveedores(data);
    } catch (e) {
      console.error("Error /proveedores:", e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProveedores();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mostrarInactivos]);

  // ==========================
  // Filtro en memoria
  // ==========================

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return proveedores;
    return proveedores.filter((p) => {
      const nombre = p.nombre?.toLowerCase() ?? "";
      const rut = p.rut?.toLowerCase() ?? "";
      const email = p.email?.toLowerCase() ?? "";
      return (
        nombre.includes(q) || rut.includes(q) || email.includes(q)
      );
    });
  }, [proveedores, search]);

  // ==========================
  // Helpers formulario
  // ==========================

  function openNewForm() {
    setEditingId(null);
    setForm({
      ...emptyForm,
      activo: true,
    });
    setErrorMsg(null);
    setOpenForm(true);
  }

  function openEditForm(p: Proveedor) {
    setEditingId(p.id);
    setForm({
      nombre: p.nombre ?? "",
      rut: p.rut ?? "",
      email: p.email ?? "",
      telefono: p.telefono ?? "",
      direccion: p.direccion ?? "",
      activo: p.activo,
    });
    setErrorMsg(null);
    setOpenForm(true);
  }

  function closeForm() {
    setOpenForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setErrorMsg(null);
  }

  function handleFormChange<K extends keyof ProveedorForm>(
    field: K,
    value: ProveedorForm[K]
  ) {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  }

  // ==========================
  // Guardar (create / update)
  // ==========================

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    // null (y no undefined) para que al editar se pueda vaciar un campo
    const payload = {
      nombre: form.nombre.trim(),
      rut: form.rut.trim() || null,
      email: form.email.trim() || null,
      telefono: form.telefono.trim() || null,
      direccion: form.direccion.trim() || null,
      activo: form.activo,
    };

    if (!payload.nombre) {
      setErrorMsg("El nombre del proveedor es obligatorio.");
      return;
    }

    try {
      setSaving(true);
      if (editingId != null) {
        await http.put(`/proveedores/${editingId}`, payload);
      } else {
        await http.post("/proveedores", payload);
      }
      await loadProveedores();
      closeForm();
    } catch (e) {
      setErrorMsg(getHttpErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  // ==========================
  // Desactivar / Reactivar
  // ==========================

  async function desactivarProveedor(p: Proveedor) {
    if (!window.confirm(`¿Desactivar proveedor "${p.nombre}"?`)) return;

    try {
      await http.delete(`/proveedores/${p.id}`);
      await loadProveedores();
    } catch (e) {
      alert(`No se pudo desactivar el proveedor: ${getHttpErrorMessage(e)}`);
    }
  }

  async function reactivarProveedor(p: Proveedor) {
    try {
      await http.put(`/proveedores/${p.id}`, { activo: true });
      await loadProveedores();
    } catch (e) {
      alert(`No se pudo reactivar el proveedor: ${getHttpErrorMessage(e)}`);
    }
  }

  // ==========================
  // Render
  // ==========================

  return (
    <>
      {/* Contenido principal de la página */}
      <div className="space-y-6">
        {/* Encabezado */}
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Proveedores
            </h2>
            <p className="text-sm text-slate-500">
              Mantén el catálogo de proveedores que luego se usan en
              ingresos y devoluciones.
            </p>
          </div>

          {puedeEscribir && (
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center justify-center rounded-full bg-primario px-4 py-2 text-sm font-medium text-blanco shadow-sm hover:bg-primario-hover"
            >
              + Nuevo proveedor
            </button>
          )}
        </div>

        {/* Filtros y búsqueda */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/90 p-3 shadow-sm md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-marca-500"
                placeholder="Buscar por nombre, RUT o email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-marca-600 focus:ring-marca-500"
              checked={mostrarInactivos}
              onChange={(e) => setMostrarInactivos(e.target.checked)}
            />
            Mostrar también inactivos
          </label>
        </div>

        {/* Lista */}
        <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Proveedores ({filtered.length}
              {loading ? " ⋯" : ""})
            </h3>
          </div>

          {filtered.length === 0 ? (
            <p className="text-sm text-slate-500">
              {loading
                ? "Cargando proveedores..."
                : "No hay proveedores para mostrar."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-2 py-2">Nombre</th>
                    <th className="px-2 py-2">RUT</th>
                    <th className="px-2 py-2">Email</th>
                    <th className="px-2 py-2">Teléfono</th>
                    <th className="px-2 py-2">Estado</th>
                    <th className="px-2 py-2 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="px-2 py-2 text-sm text-slate-900">
                        {p.nombre}
                      </td>
                      <td className="px-2 py-2 text-xs text-slate-700">
                        {p.rut || "—"}
                      </td>
                      <td className="px-2 py-2 text-xs text-slate-700">
                        {p.email || "—"}
                      </td>
                      <td className="px-2 py-2 text-xs text-slate-700">
                        {p.telefono || "—"}
                      </td>
                      <td className="px-2 py-2 text-xs">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            p.activo
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100"
                              : "bg-slate-100 text-slate-500 ring-1 ring-slate-200"
                          }`}
                        >
                          {p.activo ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right text-xs">
                        <div className={`${puedeEscribir ? "inline-flex" : "hidden"} items-center gap-2`}>
                          <button
                            type="button"
                            onClick={() => openEditForm(p)}
                            className="text-marca-700 hover:text-marca-900"
                          >
                            Editar
                          </button>
                          {p.activo ? (
                            <button
                              type="button"
                              onClick={() => desactivarProveedor(p)}
                              className="text-red-500 hover:text-red-700"
                            >
                              Desactivar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => reactivarProveedor(p)}
                              className="text-emerald-600 hover:text-emerald-800"
                            >
                              Reactivar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Slide-over tipo Ingresos */}
      {openForm && (
        <div className="fixed inset-0 z-40 flex">
          {/* Fondo oscurecido */}
          <div
            className="flex-1 bg-black/50"
            onClick={closeForm}
          />

          {/* Panel lateral */}
          <div className="relative flex w-full max-w-md flex-col bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {editingId ? "Editar proveedor" : "Nuevo proveedor"}
                </h3>
                <p className="text-xs text-slate-500">
                  Completa los datos básicos del proveedor.
                </p>
              </div>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
               aria-label="Cerrar"><X aria-hidden className="h-6 w-6" /></button>
            </div>

            {/* Mensaje de error */}
            {errorMsg && (
              <div className="mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Formulario */}
            <form
              onSubmit={handleSubmit}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Nombre *
                    </label>
                    <input
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                      value={form.nombre}
                      onChange={(e) =>
                        handleFormChange("nombre", e.target.value)
                      }
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      RUT
                    </label>
                    <input
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                      placeholder="11.111.111-1"
                      value={form.rut}
                      onChange={(e) =>
                        handleFormChange("rut", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Email
                    </label>
                    <input
                      type="email"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                      value={form.email}
                      onChange={(e) =>
                        handleFormChange("email", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Teléfono
                    </label>
                    <input
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                      value={form.telefono}
                      onChange={(e) =>
                        handleFormChange("telefono", e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Dirección
                    </label>
                    <input
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-marca-500 focus:outline-none focus:ring-1 focus:ring-marca-500"
                      value={form.direccion}
                      onChange={(e) =>
                        handleFormChange("direccion", e.target.value)
                      }
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-marca-500"
                    checked={form.activo}
                    onChange={(e) =>
                      handleFormChange("activo", e.target.checked)
                    }
                  />
                  Proveedor activo
                </label>
              </div>

              {/* Footer botones */}
              <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-4 py-3">
                <button
                  type="button"
                  onClick={closeForm}
                  className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-primario px-4 py-1.5 text-xs font-medium text-blanco shadow-sm hover:bg-primario-hover disabled:opacity-60"
                >
                  {saving
                    ? "Guardando..."
                    : editingId
                    ? "Guardar cambios"
                    : "Crear proveedor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default ProveedoresPage;
