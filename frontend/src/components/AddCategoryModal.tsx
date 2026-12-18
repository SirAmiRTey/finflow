import React, { useState, useEffect } from 'react';
import { X, Tag, Plus, Loader2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { Language, translations } from '../lib/i18n';
import { CATEGORY_SWATCHES, CATEGORY_SWATCH_META } from '../lib/theme';
import { ICON_MAP } from './CategoryIcon';
import { CategoryBadge } from './CategoryBadge';

interface AddCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  lang?: Language;
}

const AVAILABLE_ICONS = [
  'shopping-cart',
  'utensils',
  'car',
  'home',
  'briefcase',
  'laptop',
  'receipt',
  'heart-pulse',
  'shopping-bag',
  'trending-up',
  'landmark',
  'layers',
  'coffee',
  'plane',
  'gift',
  'graduation-cap',
  'music',
  'phone',
  'shield',
  'smile',
  'wrench',
  'tv',
  'activity',
  'wallet',
  'banknote',
  'sparkles',
  'film',
  'tag',
  'circle-dollar-sign',
  'gamepad-2',
  'code',
  'cigarette',
  'fuel',
  'bus',
  'pill',
  'shirt',
  'dumbbell',
  'book-open',
  'zap',
];

export const AddCategoryModal: React.FC<AddCategoryModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  lang = 'en',
}) => {
  const t = translations[lang];
  const defaultSwatch = CATEGORY_SWATCHES[0];

  const [name, setName] = useState<string>('');
  const [slug, setSlug] = useState<string>('');
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [selectedIcon, setSelectedIcon] = useState<string>('shopping-cart');
  const [selectedColor, setSelectedColor] = useState<string>(defaultSwatch);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setSlug('');
      setType('EXPENSE');
      setSelectedIcon('shopping-cart');
      setSelectedColor(defaultSwatch);
      setError(null);
    }
  }, [isOpen, defaultSwatch]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleNameChange = (val: string) => {
    setName(val);
    const autoSlug = val
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    setSlug(autoSlug);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t.categoryNameRequired);
      return;
    }

    const latinSlug = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const finalSlug = slug.trim() || latinSlug || `cat-${Date.now().toString(36)}`;

    setLoading(true);
    setError(null);
    try {
      await api.createCategory({
        name: name.trim(),
        slug: finalSlug,
        type,
        icon: selectedIcon,
        color: selectedColor,
      });

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error creating category.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-category-modal-title"
      dir={lang === 'fa' ? 'rtl' : 'ltr'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-surface border border-default rounded-t-3xl sm:rounded-2xl shadow-xl max-h-[92dvh] sm:max-h-[85vh] flex flex-col overflow-hidden animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-separator flex items-center justify-between bg-elevated/40 shrink-0">
          <h3 id="add-category-modal-title" className="font-semibold text-base text-primary flex items-center gap-2">
            <Tag className="w-4 h-4 text-accent-text" />
            <span>{t.newCategoryTitle}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.drillClose}
            className="text-muted hover:text-primary p-1.5 rounded-lg hover:bg-hover cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-expense-subtle border border-expense-border text-expense-text text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Type Toggle */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary">{t.categoryType}</label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-sunken rounded-xl border border-subtle">
              <button
                type="button"
                onClick={() => setType('EXPENSE')}
                aria-pressed={type === 'EXPENSE'}
                className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                  type === 'EXPENSE'
                    ? 'bg-expense-subtle text-expense-text border-expense-border'
                    : 'text-muted border-transparent hover:text-primary'
                }`}
              >
                {t.typeExpense}
              </button>
              <button
                type="button"
                onClick={() => setType('INCOME')}
                aria-pressed={type === 'INCOME'}
                className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                  type === 'INCOME'
                    ? 'bg-income-subtle text-income-text border-income-border'
                    : 'text-muted border-transparent hover:text-primary'
                }`}
              >
                {t.typeIncome}
              </button>
            </div>
          </div>

          {/* Name Input */}
          <div className="space-y-1.5">
            <label htmlFor="add-category-name" className="text-xs font-semibold text-secondary">
              {t.categoryName}:
            </label>
            <input
              id="add-category-name"
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-xl py-2 px-3 text-xs text-primary placeholder:text-disabled focus:outline-none"
              placeholder="e.g. Software & Cloud Subscriptions, Freelance Consulting..."
              required
            />
          </div>

          {/* Slug Input */}
          <div className="space-y-1.5">
            <label htmlFor="add-category-slug" className="text-xs font-semibold text-secondary">
              {t.categorySlug}:
            </label>
            <input
              id="add-category-slug"
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              dir="ltr"
              className="w-full bg-sunken border border-default focus:border-accent-solid rounded-xl py-2 px-3 text-xs tabular-nums text-secondary placeholder:text-disabled focus:outline-none text-left"
              placeholder="e.g. software-cloud"
              required
            />
          </div>

          {/* Icon Picker Grid */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary">{t.selectIcon}:</label>
            <div className="grid grid-cols-7 sm:grid-cols-8 gap-2 p-3 bg-sunken border border-subtle rounded-xl max-h-36 overflow-y-auto">
              {AVAILABLE_ICONS.map((iconSlug) => {
                const IconComponent = ICON_MAP[iconSlug] || Tag;
                const isSelected = selectedIcon === iconSlug;
                return (
                  <button
                    key={iconSlug}
                    type="button"
                    onClick={() => setSelectedIcon(iconSlug)}
                    title={iconSlug}
                    aria-label={iconSlug}
                    aria-pressed={isSelected}
                    className={`p-2.5 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-accent-solid text-on-accent ring-2 ring-ring'
                        : 'bg-elevated text-muted hover:text-primary hover:bg-hover'
                    }`}
                  >
                    <IconComponent className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color Picker Palette (CATEGORY_SWATCHES from theme.ts) */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-secondary">{t.selectColor}:</label>
            <div className="flex items-center gap-2 flex-wrap p-2.5 bg-sunken border border-subtle rounded-xl">
              {CATEGORY_SWATCH_META.map((swatch) => {
                const isSelected = selectedColor === swatch.hex;
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setSelectedColor(swatch.hex)}
                    title={swatch.name}
                    aria-label={swatch.name}
                    aria-pressed={isSelected}
                    className={`w-7 h-7 rounded-full transition-transform cursor-pointer border border-black/20 ${
                      isSelected ? 'ring-2 ring-ring ring-offset-2 ring-offset-sunken scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Live Preview using CategoryBadge */}
          <div className="p-3 rounded-xl bg-sunken border border-subtle flex items-center justify-between gap-3">
            <span className="text-xs text-muted shrink-0">
              {lang === 'fa' ? 'پیش‌نمایش دسته‌بندی:' : 'Live Preview:'}
            </span>
            <CategoryBadge
              name={name.trim() || (lang === 'fa' ? 'نام دسته‌بندی' : 'Category Name')}
              icon={selectedIcon}
              color={selectedColor}
              subtitle={type === 'EXPENSE' ? t.typeExpense : t.typeIncome}
              size="md"
              lang={lang}
            />
          </div>

          {/* Submit Action */}
          <div className="pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center gap-3 border-t border-separator">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary text-xs py-2.5 px-4 cursor-pointer"
            >
              {t.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 btn-primary text-xs py-2.5 cursor-pointer flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.recording}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t.saveCategoryBtn}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
