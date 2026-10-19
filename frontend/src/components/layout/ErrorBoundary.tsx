import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

// Si una pantalla falla al renderizar, muestra un aviso en vez de dejar todo en blanco.
// AppShell la reinicia al cambiar de ruta (key = pathname).
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Error en la pantalla:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-semibold">Ocurrió un error al mostrar esta pantalla.</p>
          <p className="mt-1">
            Recarga la página o vuelve a intentarlo más tarde. Si el problema sigue,
            avisa al administrador del sistema.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Recargar página
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
