import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error capturado de forma controlada por la frontera global UI
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B0B0D] px-6 text-center text-zinc-100">
          <div className="max-w-md space-y-4 rounded-md border border-[#F5B400]/40 bg-[#14161B] p-6 shadow-xl">
            <p className="font-display text-2xl font-extrabold uppercase tracking-wider text-[#F5B400]">
              CARFIX PRO
            </p>
            <h1 className="text-lg font-bold text-white">Ocurrió un problema inesperado</h1>
            <p className="text-xs leading-relaxed text-zinc-400">
              La interfaz encontró un error al renderizar esta vista. Tus datos están seguros;
              recarga la aplicación para continuar.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-sm bg-[#F5B400] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black transition hover:bg-[#eab308]"
            >
              Recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
