import { useEffect, useId, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { Eye, EyeOff, Info, TriangleAlert } from "lucide-react";
import { useAuth } from "../app/auth";
import { isHttpError } from "../lib/http";
import { borrarMotivoSalida, leerMotivoSalida, type MotivoSalida } from "../lib/motivoSalida";
import { SelectorTema } from "../components/ui/SelectorTema";
import { TEXTOS } from "../textos";
import fpLogo from "../assets/fp-icon.png";

const T = TEXTOS.login;

const MENSAJE_MOTIVO: Record<MotivoSalida, string> = {
  inactividad: T.motivoInactividad,
  expirada: T.motivoExpirada,
  salida: T.motivoSalida,
};

// Traduce la respuesta del servidor a un mensaje que dice qué hacer
function mensajeDeError(err: unknown): string {
  if (!isHttpError(err)) return T.errorInesperado;
  if (!err.response) return T.errorConexion;
  const { status } = err.response;
  if (status === 401 || status === 400) return T.errorCredenciales;
  if (status === 429) return T.errorBloqueo;
  if (status >= 500) return T.errorServidor;
  return T.errorInesperado;
}

const claseCampo =
  "block w-full rounded-md border bg-hoja px-4 py-3 text-base text-tinta shadow-sm outline-none transition-colors focus:border-marca-500 focus:ring-2 focus:ring-marca-500/30";

export default function LoginPage() {
  const { login } = useAuth();
  const id = useId();

  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [mayusculas, setMayusculas] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorCorreo, setErrorCorreo] = useState<string | null>(null);
  const [errorClave, setErrorClave] = useState<string | null>(null);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);

  // Por qué se cerró la sesión anterior (se lee una vez y se borra)
  const [motivo] = useState(leerMotivoSalida);
  useEffect(() => {
    borrarMotivoSalida();
  }, []);

  const revisarMayusculas = (e: KeyboardEvent<HTMLInputElement>) =>
    setMayusculas(e.getModifierState("CapsLock"));

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const correoLimpio = correo.trim();

    const eCorreo = !correoLimpio ? T.faltaCorreo : !correoLimpio.includes("@") ? T.correoInvalido : null;
    const eClave = !clave ? T.faltaClave : null;
    setErrorCorreo(eCorreo);
    setErrorClave(eClave);
    setErrorGeneral(null);
    if (eCorreo || eClave) return;

    setEnviando(true);
    try {
      await login(correoLimpio, clave);
      // App.tsx muestra el sistema en cuanto hay usuario
    } catch (err) {
      setErrorGeneral(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-fondo">
      <div className="flex justify-end p-3">
        <SelectorTema />
      </div>

      <main className="flex flex-1 items-start justify-center px-4 pb-12 sm:items-center">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center text-center">
            <img src={fpLogo} alt="" className="h-16 w-16" />
            <p className="mt-3 font-titulo text-3xl font-bold text-tinta">{TEXTOS.empresa}</p>
            <p className="text-base text-tinta-suave">{TEXTOS.sistema}</p>
          </div>

          <div className="rounded-lg border border-borde bg-hoja p-6 shadow-sm sm:p-8">
            <h1 className="font-titulo text-2xl font-bold text-tinta">{T.titulo}</h1>

            {motivo && (
              <p
                role="status"
                className="mt-4 flex gap-2 rounded-md border border-marca-200 bg-marca-50 px-3 py-3 text-sm text-marca-800"
              >
                <Info aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
                {MENSAJE_MOTIVO[motivo]}
              </p>
            )}

            {errorGeneral && (
              <p
                role="alert"
                className="mt-4 flex gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-700"
              >
                <TriangleAlert aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
                {errorGeneral}
              </p>
            )}

            <form onSubmit={enviar} noValidate className="mt-6 space-y-5">
              <div>
                <label htmlFor={`${id}-correo`} className="mb-1.5 block text-base font-semibold text-tinta">
                  {T.correo}
                </label>
                <input
                  id={`${id}-correo`}
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  aria-invalid={!!errorCorreo}
                  aria-describedby={errorCorreo ? `${id}-correo-error` : undefined}
                  className={`${claseCampo} ${errorCorreo ? "border-red-600" : "border-slate-300"}`}
                />
                {errorCorreo && (
                  <p id={`${id}-correo-error`} className="mt-1.5 text-sm text-red-700">
                    {errorCorreo}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor={`${id}-clave`} className="mb-1.5 block text-base font-semibold text-tinta">
                  {T.clave}
                </label>
                <div className="relative">
                  <input
                    id={`${id}-clave`}
                    type={verClave ? "text" : "password"}
                    autoComplete="current-password"
                    value={clave}
                    onChange={(e) => setClave(e.target.value)}
                    onKeyUp={revisarMayusculas}
                    onKeyDown={revisarMayusculas}
                    aria-invalid={!!errorClave}
                    aria-describedby={
                      [errorClave && `${id}-clave-error`, mayusculas && `${id}-mayus`].filter(Boolean).join(" ") ||
                      undefined
                    }
                    className={`${claseCampo} pr-24 ${errorClave ? "border-red-600" : "border-slate-300"}`}
                  />
                  <button
                    type="button"
                    onClick={() => setVerClave((v) => !v)}
                    aria-label={verClave ? T.ocultarClaveLargo : T.verClaveLargo}
                    aria-pressed={verClave}
                    className="absolute inset-y-1 right-1 flex items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-marca-700 hover:bg-marca-50"
                  >
                    {verClave ? <EyeOff aria-hidden className="h-5 w-5" /> : <Eye aria-hidden className="h-5 w-5" />}
                    {verClave ? T.ocultarClave : T.verClave}
                  </button>
                </div>
                {mayusculas && (
                  <p id={`${id}-mayus`} className="mt-1.5 flex items-center gap-1.5 text-sm text-amber-700">
                    <TriangleAlert aria-hidden className="h-4 w-4" />
                    {T.mayusculas}
                  </p>
                )}
                {errorClave && (
                  <p id={`${id}-clave-error`} className="mt-1.5 text-sm text-red-700">
                    {errorClave}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={enviando}
                className="flex min-h-14 w-full items-center justify-center rounded-md bg-primario px-4 text-lg font-semibold text-blanco shadow-sm transition-colors hover:bg-primario-hover disabled:cursor-wait disabled:opacity-80"
              >
                {enviando ? T.entrando : T.entrar}
              </button>
            </form>

            <div className="mt-6 border-t border-borde pt-4">
              <button
                type="button"
                onClick={() => setAyudaAbierta((v) => !v)}
                aria-expanded={ayudaAbierta}
                aria-controls={`${id}-ayuda`}
                className="text-left text-sm font-semibold text-marca-700 underline-offset-4 hover:underline"
              >
                {T.olvidoClave}
              </button>
              {ayudaAbierta && (
                <p id={`${id}-ayuda`} className="mt-2 text-sm text-tinta-suave">
                  {T.ayudaClave}
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
