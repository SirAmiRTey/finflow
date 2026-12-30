import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  User as UserIcon,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { api, UserDTO } from '../lib/api';
import { Language, translations } from '../lib/i18n';
import { useAuthStore } from '../store/useAuthStore';

const MAX_PASSWORD_UTF8_BYTES = 72;
const utf8Encoder = new TextEncoder();

type SettingsTab = 'profile' | 'password';

export interface AccountSettingsModalProps {
  isOpen: boolean;
  user: UserDTO | null;
  onClose: () => void;
  onNotify?: (message: string, variant?: 'success' | 'error') => void;
  lang?: Language;
}

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  isOpen,
  user,
  onClose,
  onNotify,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  // Profile state
  const [fullName, setFullName] = useState<string>(user?.full_name ?? '');
  const [profileSaving, setProfileSaving] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [showCurrentPassword, setShowCurrentPassword] = useState<boolean>(false);
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState<boolean>(false);
  const [passwordSaving, setPasswordSaving] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const wasOpenRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setActiveTab('profile');
      setFullName(user?.full_name ?? '');
      setProfileError(null);
      setProfileSuccess(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmNewPassword(false);
      setPasswordError(null);
      setPasswordSuccess(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, user?.full_name]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTabChange = (tab: SettingsTab) => {
    setActiveTab(tab);
    setProfileError(null);
    setProfileSuccess(null);
    setPasswordError(null);
    setPasswordSuccess(null);
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setProfileSaving(true);

    try {
      const updatedUser = await api.auth.updateProfile({
        full_name: fullName.trim() || null,
      });
      useAuthStore.getState().setUser(updatedUser);
      setFullName(updatedUser.full_name ?? '');
      setProfileSuccess(t.accountProfileSuccess);
      onNotify?.(t.accountProfileSuccess, 'success');
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : lang === 'fa'
          ? 'به‌روزرسانی پروفایل انجام نشد.'
          : 'Could not update profile.';
      setProfileError(message);
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError(t.accountCurrentPasswordRequired);
      return;
    }
    if (!newPassword.trim()) {
      setPasswordError(t.authPasswordBlankError);
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError(t.authPasswordMinLengthError);
      return;
    }
    if (utf8Encoder.encode(newPassword).length > MAX_PASSWORD_UTF8_BYTES) {
      setPasswordError(t.authPasswordMaxBytesError);
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError(t.accountPasswordSameError);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(t.authPasswordMismatchError);
      return;
    }

    setPasswordSaving(true);

    try {
      const authResponse = await api.auth.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      useAuthStore.getState().setAuth(authResponse);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmNewPassword(false);
      setPasswordSuccess(t.accountPasswordChangedSuccess);
      onNotify?.(t.accountPasswordChangedSuccess, 'success');
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : lang === 'fa'
          ? 'تغییر رمز عبور انجام نشد.'
          : 'Could not update password.';
      setPasswordError(message);
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-settings-title"
      data-testid="account-settings-modal"
      dir={lang === 'fa' ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface border border-default rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-separator flex items-center justify-between bg-elevated/40 flex-shrink-0">
          <h3
            id="account-settings-title"
            className="font-bold text-base text-primary flex items-center gap-2"
          >
            <UserIcon className="w-4 h-4 text-accent-text" />
            <span>{t.accountSettingsTitle}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted hover:text-primary p-1.5 rounded-lg hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Tab Switcher */}
          <div
            role="tablist"
            aria-label={t.accountSettingsTitle}
            className="grid grid-cols-2 gap-1 p-1 bg-sunken rounded-xl border border-subtle"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'profile'}
              onClick={() => handleTabChange('profile')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-accent-subtle text-accent-text border border-accent-border font-bold shadow-sm'
                  : 'text-muted hover:text-primary border border-transparent'
              }`}
            >
              {t.accountSettingsTabProfile}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'password'}
              onClick={() => handleTabChange('password')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'password'
                  ? 'bg-accent-subtle text-accent-text border border-accent-border font-bold shadow-sm'
                  : 'text-muted hover:text-primary border border-transparent'
              }`}
            >
              {t.accountSettingsTabPassword}
            </button>
          </div>

          {activeTab === 'profile' ? (
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              {profileError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{profileError}</span>
                </div>
              )}

              {profileSuccess && (
                <div
                  role="status"
                  data-testid="account-profile-success"
                  className="p-3 rounded-lg bg-income-subtle border border-income-border text-income-text text-xs flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-sunken border border-subtle space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted shrink-0">{t.accountProfileEmailLabel}</span>
                  <bdi dir="ltr" className="text-secondary truncate">
                    {user?.email || '—'}
                  </bdi>
                </div>
                <div className="border-t border-separator pt-2.5 flex items-center justify-between gap-3">
                  <span className="text-muted shrink-0">{t.accountProfileUsernameLabel}</span>
                  <bdi dir="ltr" className="text-secondary truncate">
                    {user?.username || '—'}
                  </bdi>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-full-name"
                  className="block text-xs font-semibold text-primary"
                >
                  {t.authFullNameLabel}
                </label>
                <div className="relative">
                  <UserIcon className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                  <input
                    id="account-full-name"
                    type="text"
                    maxLength={100}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.authFullNamePlaceholder}
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-3 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="flex-1 btn-primary text-xs py-2.5 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {profileSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.accountProfileSaving}</span>
                    </>
                  ) : (
                    <span>{t.accountProfileSaveBtn}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary text-xs py-2.5 px-4 cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
              <div className="p-3 rounded-lg bg-elevated border border-subtle text-[11px] text-secondary flex items-start gap-2 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-accent-text mt-0.5 flex-shrink-0" />
                <span>{t.accountPasswordOtherDevicesNotice}</span>
              </div>

              {passwordError && (
                <div
                  role="alert"
                  data-testid="account-password-error"
                  className="p-3 rounded-lg bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div
                  role="status"
                  data-testid="account-password-success"
                  className="p-3 rounded-lg bg-income-subtle border border-income-border text-income-text text-xs flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="account-current-password"
                  className="block text-xs font-semibold text-primary"
                >
                  {t.accountCurrentPasswordLabel}
                </label>
                <div className="relative" dir="ltr">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                  <input
                    id="account-current-password"
                    type={showCurrentPassword ? 'text' : 'password'}
                    required
                    dir="ltr"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder={t.authPasswordPlaceholder}
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-10 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-start"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    aria-label={showCurrentPassword ? t.authHidePassword : t.authShowPassword}
                    className="absolute end-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-new-password"
                  className="block text-xs font-semibold text-primary"
                >
                  {t.accountNewPasswordLabel}
                </label>
                <div className="relative" dir="ltr">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                  <input
                    id="account-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    dir="ltr"
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={t.authPasswordPlaceholder}
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-10 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-start"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? t.authHidePassword : t.authShowPassword}
                    className="absolute end-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-muted">{t.authPasswordHint}</p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-confirm-new-password"
                  className="block text-xs font-semibold text-primary"
                >
                  {t.accountConfirmNewPasswordLabel}
                </label>
                <div className="relative" dir="ltr">
                  <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
                  <input
                    id="account-confirm-new-password"
                    type={showConfirmNewPassword ? 'text' : 'password'}
                    required
                    dir="ltr"
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder={t.authConfirmPasswordPlaceholder}
                    className="w-full bg-sunken border border-default focus:border-accent-solid rounded-lg ps-9 pe-10 py-2.5 text-sm text-primary placeholder:text-disabled focus:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors text-start"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmNewPassword((prev) => !prev)}
                    aria-label={showConfirmNewPassword ? t.authHidePassword : t.authShowPassword}
                    className="absolute end-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showConfirmNewPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="flex-1 btn-primary text-xs py-2.5 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {passwordSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.accountChangingPassword}</span>
                    </>
                  ) : (
                    <span>{t.accountChangePasswordBtn}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary text-xs py-2.5 px-4 cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
