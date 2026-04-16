import React, { ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (error.message.includes('ResizeObserver')) {
      console.warn("ResizeObserver Error Caught:", error);
    } else {
      console.error("Uncaught error:", error, errorInfo);
    }
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 bg-apple-red/5 rounded-2xl border border-apple-red/20 m-4">
          <AlertTriangle className="text-apple-red w-12 h-12 mb-4" />
          <h2 className="text-lg font-bold text-white mb-2">Erreur d'affichage</h2>
          <p className="text-sm text-slate-400 max-w-md text-center mb-6">
            Ce composant a rencontré une erreur inattendue lors de son rendu.
            <br/><span className="text-xs font-mono mt-2 block text-apple-red/70">{this.state.error?.message}</span>
          </p>
          <button 
            onClick={() => this.setState({ hasError: false, error: null })}
            className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-sm font-bold transition-all"
          >
            <RefreshCw size={16} /> Réessayer
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

if (typeof window !== 'undefined') {
  const eLog = console.error;
  console.error = (...args: any[]) => {
    if (typeof args[0] === 'string' && args[0].includes('ResizeObserver loop limit exceeded')) {
      return;
    }
    eLog(...args);
  };
  window.addEventListener('error', (e) => {
    if (e.message === 'ResizeObserver loop limit exceeded' || e.message === 'ResizeObserver loop completed with undelivered notifications.') {
      e.stopImmediatePropagation();
    }
  });
}
