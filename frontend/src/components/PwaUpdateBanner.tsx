import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { Language } from '../lib/i18n';

interface PwaUpdateBannerProps {
  lang: Language;
}

export const PwaUpdateBanner: React.FC<PwaUpdateBannerProps> = ({ lang }) => {
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<{ updateSW?: () => void }>;
      if (typeof customEvent.detail?.updateSW === 'function') {
        setApplyUpdate(() => customEvent.detail.updateSW!);
      }
    };
    window.addEventListener('finflow:sw-update', handler);
    return () => window.removeEventListener('finflow:sw-update', handler);
  }, []);

  if (!applyUpdate) return null;

  const isFa = lang === 'fa';

  return (
    <div
      role="status"
      data-testid="pwa-update-banner"
      className="fixed bottom-20 md:bottom-6 end-4 start-4 md:start-auto z-[60] max-w-sm bg-elevated border border-accent-border text-primary px-4 py-3 rounded-xl shadow-xl flex items-center justify-between gap-3"
    >
      <span className="text-xs font-medium">
        {isFa ? 'نسخه جدید آماده است.' : 'A new version is available.'}
      </span>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => applyUpdate()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-accent-solid text-on-accent text-xs font-semibold hover:bg-accent-solid-hover transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isFa ? 'به‌روزرسانی' : 'Update'}</span>
        </button>
        <button
          type="button"
          onClick={() => setApplyUpdate(null)}
          aria-label={isFa ? 'بستن' : 'Dismiss'}
          className="p-1 rounded-lg text-muted hover:text-primary hover:bg-hover transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
