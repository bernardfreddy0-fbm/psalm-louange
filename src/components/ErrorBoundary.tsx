import { Component, type ReactNode, type ErrorInfo } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { consignerErreur } from '@/lib/observabilite';

interface Props {
  children: ReactNode;
  /** Optionnel : afficher un message contextuel selon la page */
  pageName?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // `console.error` seul n'était visible que par qui a la console ouverte —
    // c'est-à-dire personne, un dimanche matin. On garde la trace locale ET on
    // fait remonter.
    consignerErreur(error, { composant: info.componentStack });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="max-w-md w-full text-center">
          <div className="w-16 h-16 rounded-2xl bg-destructive/10 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle size={28} className="text-destructive" />
          </div>

          <h2 className="text-lg font-bold text-foreground mb-1">
            Quelque chose s'est mal passé
          </h2>
          <p className="text-sm text-muted-foreground mb-6">
            {this.props.pageName
              ? `Une erreur inattendue s'est produite sur "${this.props.pageName}".`
              : "Une erreur inattendue s'est produite."}
            {' '}Rechargez la page pour réessayer.
          </p>

          {/* Détail de l'erreur en mode dev uniquement */}
          {import.meta.env.DEV && this.state.error && (
            <pre className="text-left text-[10px] bg-muted rounded-lg p-3 mb-4 overflow-auto max-h-32 text-muted-foreground">
              {this.state.error.message}
            </pre>
          )}

          <div className="flex gap-3 justify-center">
            <button
              onClick={this.handleReset}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80 text-sm font-medium transition-colors"
            >
              <RefreshCw size={14} />
              Réessayer
            </button>
            <button
              onClick={() => { window.location.href = '/'; }}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-sm font-medium transition-opacity"
            >
              Retour à l'accueil
            </button>
          </div>
        </div>
      </div>
    );
  }
}
