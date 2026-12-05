import { Component, type ErrorInfo, type ReactNode } from 'react';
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

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Junte] Unexpected UI error:', error.message, info.componentStack);
  }

  handleReload = () => {
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="invite-shell">
          <div className="invite-card" style={{ textAlign: 'center', alignItems: 'center' }}>
            <BrandMark size={36} />
            <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
              Algo salió mal en esta pantalla
            </h1>
            <p style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>
              Tus calendarios y votos están seguros. Recarga para volver a empezar.
            </p>
            <button type="button" className="btn btn-primary" onClick={this.handleReload}>
              Recargar Junte
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
