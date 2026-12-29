import React, { useEffect } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { Language, translations } from '../lib/i18n';

export interface ConfirmModalProps {
  isOpen: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
  lang: Language;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  loading = false,
  lang,
  onConfirm,
  onCancel,
}) => {
  const t = translations[lang];

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-message"
        data-testid="confirm-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm card p-5 sm:p-6 space-y-4 shadow-2xl border border-default"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                variant === 'danger'
                  ? 'bg-expense-subtle border-expense-border text-expense-text'
                  : 'bg-accent-subtle border-accent-border text-accent-text'
              }`}
            >
              <AlertTriangle className="w-4.5 h-4.5" />
            </div>
            <h3 id="confirm-modal-title" className="text-sm font-bold text-primary truncate">
              {title ?? t.confirmModalTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label={t.cancelBtn}
            className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p id="confirm-modal-message" className="text-xs sm:text-sm text-muted leading-relaxed">
          {message}
        </p>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="btn-secondary text-xs py-2 px-4 cursor-pointer disabled:opacity-50"
          >
            {cancelLabel ?? t.confirmModalCancel}
          </button>
          <button
            type="button"
            data-testid="confirm-modal-confirm-btn"
            onClick={onConfirm}
            disabled={loading}
            className={`text-xs font-semibold py-2 px-4 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60 ${
              variant === 'danger'
                ? 'bg-expense-solid text-white hover:opacity-90'
                : 'btn-primary'
            }`}
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{confirmLabel ?? t.confirmModalConfirm}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
