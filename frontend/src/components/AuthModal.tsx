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
  Eye,
  EyeOff,
  Globe,
  Scale,
} from 'lucide-react';
import { api } from '../lib/api';
import { Language, translations } from '../lib/i18n';
import { queryKeys } from '../lib/queryKeys';
import { useAuthStore } from '../store/useAuthStore';
import { FinFlowLogo } from './FinFlowLogo';

const MAX_PASSWORD_UTF8_BYTES = 72;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const utf8Encoder = new TextEncoder();

export interface AuthModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onSuccess?: () => void;
  lang?: Language;
  onToggleLanguage?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  lang = 'en',
  onToggleLanguage,
}) => {
  const t = translations[lang];
  const [isSignUp, setIsSignUp] = useState<boolean>(false);
  const [identifier, setIdentifier] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);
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
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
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

  const switchMode = (signUp: boolean) => {
    setIsSignUp(signUp);
    setErrorMsg(null);
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim().toLowerCase();

    if (effectiveIsSignUp) {
      if (!EMAIL_REGEX.test(trimmedEmail)) {
        setErrorMsg(t.authInvalidEmailError);
        return;
      }
      if (!password.trim()) {
        setErrorMsg(t.authPasswordBlankError);
        return;
      }
      if (password.length < 8) {
        setErrorMsg(t.authPasswordMinLengthError);
        return;
      }
      if (utf8Encoder.encode(password).length > MAX_PASSWORD_UTF8_BYTES) {
        setErrorMsg(t.authPasswordMaxBytesError);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(t.authPasswordMismatchError);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      const authResponse = effectiveIsSignUp
        ? await api.auth.register({
            email: trimmedEmail,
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
        className="relative w-full max-w-md bg-surface border border-default border-t-2 border-t-accent-solid rounded-2xl p-6 sm:p-8 shadow-xl max-h-[92vh] overflow-y-auto animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {onToggleLanguage && (
          <button
            type="button"
            onClick={onToggleLanguage}
            data-testid="auth-language-toggle"
            className="absolute top-4 start-4 h-8 px-2.5 rounded-lg bg-elevated hover:bg-hover border border-default hover:border-strong flex items-center gap-1.5 text-xs font-medium text-secondary hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Globe className="w-3.5 h-3.5 text-accent-text" />
            <span>{t.languageSwitch}</span>
          </button>
        )}

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="absolute top-4 end-4 w-8 h-8 rounded-lg bg-elevated hover:bg-hover border border-default flex items-center justify-center text-muted hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Header */}
        <div className="text-center mb-6 pt-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-sunken border border-accent-border mb-3.5 shadow-sm">
            <FinFlowLogo className="w-7 h-7" />
          </div>
          <h2 id="auth-modal-title" className="text-xl sm:text-2xl font-bold text-primary">
            {effectiveIsSignUp ? t.authCreateAccountTitle : t.authWelcomeBack}
          </h2>
          <p className="text-xs text-muted mt-1.5 leading-relaxed">
            {effectiveIsSignUp ? t.authSubtitleSignUp : t.authSubtitleSignIn}
          </p>
        </div>

        {/* Mode Toggle */}
        {allowPublicRegistration && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-sunken rounded-xl border border-subtle mb-5">
            <button
              type="button"
              onClick={() => switchMode(false)}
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
              onClick={() => switchMode(true)}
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
          <div
            role="alert"
            data-testid="auth-error-message"
            className="mb-4 p-3 rounded-lg bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate={effectiveIsSignUp} className="space-y-4">
          {effectiveIsSignUp ? (
            <>
              <div className="space-y-1.5">
                <label htmlFor="auth-fullname" className="block text-xs font-semibold text-primary">
                  {t.authFullNameLabel}
                </label>
                <div className="relative">
                  <UserIcon className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.authFullNamePlaceholder}
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-3 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-semibold text-primary">
                  {t.authEmailLabel}
                </label>
                <div className="relative" dir="ltr">
                  <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    dir="ltr"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.authEmailPlaceholder}
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-3 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-start"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <label htmlFor="auth-identifier" className="block text-xs font-semibold text-primary">
                {t.authIdentifierLabel}
              </label>
              <div className="relative" dir="ltr">
                <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                <input
                  id="auth-identifier"
                  type="text"
                  required
                  dir="ltr"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t.authIdentifierPlaceholder}
                  className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-3 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-start"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="block text-xs font-semibold text-primary">
              {t.authPasswordLabel}
            </label>
            <div className="relative" dir="ltr">
              <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                dir="ltr"
                minLength={effectiveIsSignUp ? 8 : undefined}
                autoComplete={effectiveIsSignUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.authPasswordPlaceholder}
                className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-10 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-start"
              />
              <button
                type="button"
                data-testid="auth-toggle-password"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? t.authHidePassword : t.authShowPassword}
                className="absolute end-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {effectiveIsSignUp && (
              <p className="text-[11px] text-muted">{t.authPasswordHint}</p>
            )}
          </div>

          {effectiveIsSignUp && (
            <div className="space-y-1.5">
              <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-primary">
                {t.authConfirmPasswordLabel}
              </label>
              <div className="relative" dir="ltr">
                <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                <input
                  id="auth-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  dir="ltr"
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t.authConfirmPasswordPlaceholder}
                  className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-10 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-start"
                />
                <button
                  type="button"
                  data-testid="auth-toggle-confirm-password"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? t.authHidePassword : t.authShowPassword}
                  className="absolute end-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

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

        {/* Quiet Value & Privacy Cues */}
        <div className="mt-6 pt-4 border-t border-separator space-y-2.5" data-testid="auth-trust-cues">
          <div className="flex items-start gap-2.5 text-[11px] text-muted leading-relaxed">
            <Scale className="w-3.5 h-3.5 text-accent-text mt-0.5 flex-shrink-0" />
            <span>{t.authTrustDoubleEntry}</span>
          </div>
          <div className="flex items-start gap-2.5 text-[11px] text-muted leading-relaxed">
            <Lock className="w-3.5 h-3.5 text-income-text mt-0.5 flex-shrink-0" />
            <span>{t.authTrustSmsPrivacy}</span>
          </div>
          <div className="flex items-start gap-2.5 text-[11px] text-muted leading-relaxed">
            <ShieldCheck className="w-3.5 h-3.5 text-muted mt-0.5 flex-shrink-0" />
            <span>{t.authTrustZeroTelemetry}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
