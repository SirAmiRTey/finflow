import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Lock,
  Mail,
  User as UserIcon,
  ArrowRight,
  ShieldCheck,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { api } from '../lib/api';
import { Language, translations } from '../lib/i18n';
import { queryKeys } from '../lib/queryKeys';
import { useAuthStore } from '../store/useAuthStore';
import { FinFlowLogo } from './FinFlowLogo';

export interface AuthModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onSuccess?: () => void;
  lang?: Language;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [isSignUp, setIsSignUp] = useState<boolean>(false);
  const [identifier, setIdentifier] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const authConfigQuery = useQuery({
    queryKey: queryKeys.authConfig,
    queryFn: ({ signal }) => api.auth.config(signal),
    enabled: isOpen,
    retry: false,
    staleTime: 60_000,
  });

  // Fail closed: hide Create Account while loading, on error, or when disabled on the server.
  const allowPublicRegistration = authConfigQuery.data?.allow_public_registration === true;
  const effectiveIsSignUp = isSignUp && allowPublicRegistration;

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const authResponse = effectiveIsSignUp
        ? await api.auth.register({
            email: email.trim().toLowerCase(),
            password,
            full_name: fullName.trim() || undefined,
            currency_preference: 'k-toman',
          })
        : await api.auth.login({
            identifier: identifier.trim(),
            password,
          });

      useAuthStore.getState().setAuth(authResponse);
      onSuccess?.();
      onClose?.();
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : lang === 'fa'
          ? 'احراز هویت ناموفق بود. لطفاً اطلاعات ورود را بررسی کنید.'
          : 'Failed to authenticate. Please check your credentials.';
      setErrorMsg(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      dir={lang === 'fa' ? 'rtl' : 'ltr'}
      onClick={() => onClose?.()}
    >
      <div
        className="relative w-full max-w-md bg-surface border border-default rounded-2xl p-6 sm:p-8 shadow-xl max-h-[92vh] overflow-y-auto animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="absolute top-4 end-4 w-8 h-8 rounded-lg bg-elevated hover:bg-hover border border-default flex items-center justify-center text-muted hover:text-primary transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-sunken border border-accent-border mb-3.5 shadow-sm">
            <FinFlowLogo className="w-7 h-7" />
          </div>
          <h2 id="auth-modal-title" className="text-xl sm:text-2xl font-bold tracking-tight text-primary">
            {effectiveIsSignUp ? t.authCreateAccountTitle : t.authWelcomeBack}
          </h2>
          <p className="text-xs text-muted mt-1.5">
            {effectiveIsSignUp ? t.authSubtitleSignUp : t.authSubtitleSignIn}
          </p>
        </div>

        {/* Mode Toggle */}
        {allowPublicRegistration && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-sunken rounded-xl border border-subtle mb-5">
            <button
              type="button"
              onClick={() => {
                setIsSignUp(false);
                setErrorMsg(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                !effectiveIsSignUp
                  ? 'bg-accent-subtle text-accent-text border border-accent-border font-bold shadow-sm'
                  : 'text-muted hover:text-primary border border-transparent'
              }`}
            >
              {t.authSignIn}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSignUp(true);
                setErrorMsg(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                effectiveIsSignUp
                  ? 'bg-accent-subtle text-accent-text border border-accent-border font-bold shadow-sm'
                  : 'text-muted hover:text-primary border border-transparent'
              }`}
            >
              {t.authSignUp}
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {effectiveIsSignUp ? (
            <>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-primary">{t.authFullNameLabel}</label>
                <div className="relative">
                  <UserIcon className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.authFullNamePlaceholder}
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-3 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-primary">{t.authEmailLabel}</label>
                <div className="relative">
                  <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.authEmailPlaceholder}
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-3 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-left dir-ltr"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-primary">{t.authIdentifierLabel}</label>
              <div className="relative">
                <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t.authIdentifierPlaceholder}
                  className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-3 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-left dir-ltr"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-primary">{t.authPasswordLabel}</label>
            <div className="relative">
              <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.authPasswordPlaceholder}
                className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-3 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-left dir-ltr"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full btn-primary py-3 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{effectiveIsSignUp ? t.authCreatingAccount : t.authSigningIn}</span>
              </>
            ) : (
              <>
                <span>{effectiveIsSignUp ? t.authSignUpBtn : t.authSignInBtn}</span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-separator flex items-center justify-center gap-2 text-[11px] text-muted">
          <ShieldCheck className="w-3.5 h-3.5 text-income-text flex-shrink-0" />
          <span>{t.authSelfHostedBadge}</span>
        </div>
      </div>
    </div>
  );
};
