import React, { useState, useEffect } from 'react';
import { X, Tag, Plus, Loader2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { Language, translations } from '../lib/i18n';
import { ICON_MAP } from './CategoryIcon';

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
];

const AVAILABLE_COLORS = [
  '#6366F1', // Electric Indigo
  '#10B981', // Mint Green
  '#F43F5E', // Rose
  '#F97316', // Orange
  '#06B6D4', // Cyan
  '#8B5CF6', // Purple
  '#EC4899', // Pink
  '#3B82F6', // Blue
  '#EAB308', // Amber
  '#64748B', // Slate
];

export const AddCategoryModal: React.FC<AddCategoryModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  lang = 'en',
}) => {
  const t = translations[lang];
  const [name, setName] = useState<string>('');
  const [slug, setSlug] = useState<string>('');
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [selectedIcon, setSelectedIcon] = useState<string>('shopping-cart');
  const [selectedColor, setSelectedColor] = useState<string>('#6366F1');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setSlug('');
      setType('EXPENSE');
      setSelectedIcon('shopping-cart');
      setSelectedColor('#6366F1');
      setError(null);
    }
  }, [isOpen]);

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

  const SelectedIconComp = ICON_MAP[selectedIcon] || Tag;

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
    } catch (err: any) {
      setError(err.message || 'Error creating category.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-card border border-border/80 rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] sm:max-h-[85vh] flex flex-col overflow-hidden animate-slide-up sm:animate-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between bg-secondary/30 flex-shrink-0">
          <h3 className="font-bold text-base text-foreground flex items-center gap-2">
            <Tag className="w-5 h-5 text-accent" />
            <span>{t.newCategoryTitle}</span>
          </h3>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body with scroll */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-lg bg-destructive/15 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Type Toggle */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.categoryType}</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('EXPENSE')}
                className={`py-2 text-xs font-bold rounded-lg border cursor-pointer transition-all ${
                  type === 'EXPENSE'
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/40 shadow-sm'
                    : 'bg-muted/40 text-muted-foreground border-border hover:bg-muted/60'
                }`}
              >
                {t.typeExpense}
              </button>
              <button
                type="button"
                onClick={() => setType('INCOME')}
                className={`py-2 text-xs font-bold rounded-lg border cursor-pointer transition-all ${
                  type === 'INCOME'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40 shadow-sm'
                    : 'bg-muted/40 text-muted-foreground border-border hover:bg-muted/60'
                }`}
              >
                {t.typeIncome}
              </button>
            </div>
          </div>

          {/* Name Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.categoryName}:</label>
            <input
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-xs text-foreground focus:outline-none"
              placeholder="e.g. Software & Cloud Subscriptions, Freelance Consulting..."
              required
            />
          </div>

          {/* Slug Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.categorySlug}:</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full bg-secondary/60 border border-border focus:border-accent rounded-lg py-2 px-3 text-xs font-mono text-muted-foreground focus:outline-none"
              placeholder="e.g. software-cloud"
              required
            />
          </div>

          {/* Icon Picker Grid */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.selectIcon}:</label>
            <div className="grid grid-cols-7 sm:grid-cols-8 gap-2 p-3 bg-secondary/25 border border-border/50 rounded-xl max-h-36 overflow-y-auto">
              {AVAILABLE_ICONS.map((iconSlug) => {
                const IconComponent = ICON_MAP[iconSlug] || Tag;
                const isSelected = selectedIcon === iconSlug;
                return (
                  <button
                    key={iconSlug}
                    type="button"
                    onClick={() => setSelectedIcon(iconSlug)}
                    title={iconSlug}
                    className={`p-2.5 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-accent text-white shadow-glow ring-2 ring-accent'
                        : 'bg-secondary/60 text-muted-foreground hover:text-foreground hover:bg-secondary'
                    }`}
                  >
                    <IconComponent className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color Picker Palette */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">{t.selectColor}:</label>
            <div className="flex items-center gap-2 flex-wrap p-2.5 bg-secondary/25 border border-border/50 rounded-xl">
              {AVAILABLE_COLORS.map((c) => {
                const isSelected = selectedColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedColor(c)}
                    className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                      isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-card scale-110' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                );
              })}
            </div>
          </div>

          {/* Live Preview */}
          <div className="p-3 rounded-xl bg-secondary/35 border border-border/60 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">{lang === 'fa' ? 'پیش‌نمایش دسته‌بندی:' : 'Live Preview:'}</span>
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold text-white shadow-sm"
              style={{ backgroundColor: selectedColor }}
            >
              <SelectedIconComp className="w-4 h-4" />
              <span>{name.trim() || (lang === 'fa' ? 'نام دسته‌بندی' : 'Category Name')}</span>
              <span className="text-[10px] opacity-80 font-normal">
                ({type === 'EXPENSE' ? t.typeExpense : t.typeIncome})
              </span>
            </div>
          </div>

          {/* Submit Action */}
          <div className="pt-3 flex items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 btn-primary text-xs py-2.5 cursor-pointer shadow-glow flex items-center justify-center gap-2"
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
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary text-xs py-2.5 px-4 cursor-pointer"
            >
              {t.cancelBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
