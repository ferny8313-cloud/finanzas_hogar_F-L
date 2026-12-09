import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Ha ocurrido un error inesperado.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage =
        'No se pudo completar la operación con la base de datos. Comprueba tu conexión o vuelve a intentarlo.';

      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'No tienes permisos suficientes para realizar esta operación. Verifica que has iniciado sesión con una cuenta verificada.';
      } else if (this.state.message.includes('Quota exceeded')) {
        friendlyMessage =
          'Se ha alcanzado el límite diario gratuito de operaciones en Firestore. La cuota se restablecerá a medianoche (hora del Pacífico).';
      }

      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8">
            <h1 className="text-xl font-semibold text-slate-900">Se produjo un problema</h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{friendlyMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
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
