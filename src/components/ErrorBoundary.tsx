import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error captured cleanly by UI fallback
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="prose-shell" role="alert">
          <div className="prose-card">
            <p className="section-kicker">Algo salió mal</p>
            <h1>Ocurrió un error inesperado</h1>
            <p>
              No se perdió ninguno de tus datos guardados. Puedes recargar la página para continuar
              con normalidad.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Recargar Fechaya
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  this.setState({ hasError: false });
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
