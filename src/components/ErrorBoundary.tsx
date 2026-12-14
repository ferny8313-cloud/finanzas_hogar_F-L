import { Component, type ErrorInfo, type ReactNode } from 'react';
import { signOut } from 'firebase/auth';
import { auth, type FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function parseErrorDetail(rawMessage: string): {
  errorText: string;
  contextHint: string | null;
} {
  try {
    const parsed = JSON.parse(rawMessage) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string') {
      const parts: string[] = [];
      if (parsed.operationType) parts.push(`op: ${parsed.operationType}`);
      if (parsed.path) parts.push(`ruta: ${parsed.path}`);
      if (parsed.authInfo?.emailVerified === false) parts.push('email no verificado');
      return {
        errorText: parsed.error,
        contextHint: parts.length > 0 ? parts.join(' · ') : null,
      };
    }
  } catch {
    // Not JSON; fall back to raw message
  }
  return { errorText: rawMessage, contextHint: null };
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

  private handleSignOutReload = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore signOut errors and reload cleanly
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const { errorText, contextHint } = parseErrorDetail(this.state.message);
      const lower = errorText.toLowerCase();

      let friendlyMessage =
        'No se pudo completar la operación con la base de datos. Comprueba tu conexión o vuelve a intentarlo.';

      if (errorText.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'No tienes permisos suficientes para acceder a estos datos. Verifica que has iniciado sesión con una cuenta de Google verificada y autorizada.';
      } else if (errorText.includes('Quota exceeded')) {
        friendlyMessage =
          'Se ha alcanzado el límite diario gratuito de operaciones en Firestore. La cuota se restablecerá a medianoche (hora del Pacífico).';
      } else if (
        lower.includes('offline') ||
        lower.includes('unavailable') ||
        lower.includes('network') ||
        lower.includes('failed to get document')
      ) {
        friendlyMessage =
          'No se pudo conectar con Firestore desde este dispositivo. Comprueba tu conexión a internet o prueba desactivar bloqueadores de anuncios/VPN.';
      }

      const shortDetail = errorText.length > 180 ? `${errorText.slice(0, 180)}…` : errorText;

      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8">
            <h1 className="text-xl font-semibold text-slate-900">Se produjo un problema</h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{friendlyMessage}</p>

            {shortDetail && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600 break-words">
                <p>{shortDetail}</p>
                {contextHint && <p className="mt-1 text-slate-500">{contextHint}</p>}
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                Recargar aplicación
              </button>
              <button
                type="button"
                onClick={() => void this.handleSignOutReload()}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
