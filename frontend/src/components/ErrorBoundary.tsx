import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';
import { Language, translations } from '../lib/i18n';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

function detectLanguage(): Language {
  try {
    const saved = localStorage.getItem('finflow_lang');
    return saved === 'fa' ? 'fa' : 'en';
  } catch {
    return 'en';
  }
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('FinFlow ErrorBoundary caught error:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = detectLanguage();
    const t = translations[lang];
    const dir = lang === 'fa' ? 'rtl' : 'ltr';

    return (
      <div
        dir={dir}
        lang={lang}
        role="alert"
        data-testid="error-boundary-fallback"
        className="min-h-screen bg-canvas text-primary flex items-center justify-center p-4 sm:p-6 font-sans"
      >
        <div className="max-w-md w-full card p-6 sm:p-7 space-y-5 text-center shadow-xl border border-expense-border">
          <div className="w-12 h-12 rounded-2xl bg-expense-subtle border border-expense-border text-expense-text flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-base sm:text-lg font-bold text-primary">{t.errorBoundaryTitle}</h1>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">{t.errorBoundaryDesc}</p>
          </div>

          {this.state.error?.message && (
            <div className="p-3 rounded-xl bg-sunken border border-subtle text-[11px] text-muted break-words text-start font-mono">
              {this.state.error.message}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="btn-secondary w-full sm:w-auto text-xs py-2.5 px-4 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.errorBoundaryTryAgain}</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="btn-primary w-full sm:w-auto text-xs py-2.5 px-4 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{t.errorBoundaryReload}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
