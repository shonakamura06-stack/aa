import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Keep error details internal; never leak stack traces to end users
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="page-wrap" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
          <div className="invite-card" style={{ maxWidth: 480, textAlign: 'center' }}>
            <div style={{ display: 'inline-flex', marginBottom: 12 }}>
              <BrandMark size={30} />
            </div>
            <div className="eyebrow">Interrupción inesperada</div>
            <h1 className="font-serif" style={{ fontSize: '1.55rem', fontWeight: 500, marginTop: 6 }}>
              Algo se desconectó en la pantalla
            </h1>
            <p style={{ marginTop: 10, fontSize: 'var(--text-sm)', color: 'var(--ink-2)', lineHeight: 1.55 }}>
              Tus juntes y votos siguen guardados de forma segura en el servidor. Recarga la página
              para continuar donde quedaste.
            </p>
            <div style={{ marginTop: 18, display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => window.location.reload()}
              >
                <RefreshCw size={14} />
                Recargar Junte
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  window.location.href = '/';
                }}
              >
                Ir al inicio
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
