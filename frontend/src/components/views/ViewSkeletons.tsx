import React from 'react';

const SkeletonBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden="true" className={`rounded-lg bg-elevated/80 animate-pulse ${className}`} />
);

export const OverviewSkeleton: React.FC = () => (
  <div
    data-testid="view-skeleton-overview"
    aria-busy="true"
    className="space-y-5 sm:space-y-6"
  >
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-7 w-7 rounded-lg" />
          </div>
          <div className="space-y-2">
            <SkeletonBlock className="h-7 w-32" />
            <SkeletonBlock className="h-3 w-40" />
          </div>
        </div>
      ))}
    </div>

    <div className="card p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <SkeletonBlock className="h-4 w-44" />
        <SkeletonBlock className="h-3 w-28" />
      </div>
      <SkeletonBlock className="h-2 w-full rounded-full" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-3 rounded-xl bg-sunken/60 border border-subtle space-y-2">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-5 w-24" />
          </div>
        ))}
      </div>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
      <div className="space-y-3">
        <SkeletonBlock className="h-4 w-32" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-3.5 rounded-xl bg-surface border border-subtle flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SkeletonBlock className="h-8 w-8 rounded-lg shrink-0" />
              <div className="space-y-1.5">
                <SkeletonBlock className="h-3 w-24" />
                <SkeletonBlock className="h-2.5 w-16" />
              </div>
            </div>
            <SkeletonBlock className="h-3.5 w-16" />
          </div>
        ))}
      </div>

      <div className="lg:col-span-2 space-y-3">
        <SkeletonBlock className="h-4 w-36" />
        <div className="bg-surface border border-subtle rounded-xl divide-y divide-separator overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <SkeletonBlock className="h-9 w-9 rounded-xl shrink-0" />
                <div className="space-y-1.5">
                  <SkeletonBlock className="h-3.5 w-32 sm:w-44" />
                  <SkeletonBlock className="h-2.5 w-24" />
                </div>
              </div>
              <SkeletonBlock className="h-4 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

export const AnalyticsSkeleton: React.FC = () => (
  <div
    data-testid="view-skeleton-analytics"
    aria-busy="true"
    className="space-y-5 sm:space-y-6"
  >
    <div className="card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-2">
        <SkeletonBlock className="h-4 w-32" />
        <SkeletonBlock className="h-3 w-56 max-w-full" />
      </div>
      <SkeletonBlock className="h-7 w-28 rounded-full" />
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="h-3 w-20" />
          </div>
          <SkeletonBlock className="h-56 w-full rounded-xl" />
        </div>
      ))}
    </div>
  </div>
);

export const TransactionsSkeleton: React.FC = () => (
  <div
    data-testid="view-skeleton-transactions"
    aria-busy="true"
    className="space-y-4 sm:space-y-5"
  >
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <SkeletonBlock className="h-5 w-44" />
      <SkeletonBlock className="h-9 w-28 rounded-xl" />
    </div>

    <div className="flex flex-col sm:flex-row gap-2.5">
      <SkeletonBlock className="h-10 flex-1 rounded-xl" />
      <SkeletonBlock className="h-10 w-full sm:w-44 rounded-xl" />
    </div>

    <div className="bg-surface border border-subtle rounded-xl divide-y divide-separator overflow-hidden">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SkeletonBlock className="h-9 w-9 rounded-xl shrink-0" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3.5 w-32 sm:w-48" />
              <SkeletonBlock className="h-2.5 w-24" />
            </div>
          </div>
          <SkeletonBlock className="h-4 w-20 shrink-0" />
        </div>
      ))}
    </div>
  </div>
);

export const AccountsSkeleton: React.FC = () => (
  <div
    data-testid="view-skeleton-accounts"
    aria-busy="true"
    className="space-y-5 sm:space-y-6"
  >
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-2">
        <SkeletonBlock className="h-4 w-36" />
        <SkeletonBlock className="h-3 w-52 max-w-full" />
      </div>
      <div className="flex flex-wrap gap-2">
        <SkeletonBlock className="h-8 w-36 rounded-lg" />
        <SkeletonBlock className="h-8 w-28 rounded-lg" />
        <SkeletonBlock className="h-8 w-28 rounded-lg" />
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-8 w-8 rounded-lg" />
          </div>
          <SkeletonBlock className="h-7 w-36" />
          <SkeletonBlock className="h-3 w-24" />
        </div>
      ))}
    </div>
  </div>
);

export const DebtsSkeleton: React.FC = () => (
  <div
    data-testid="view-skeleton-debts"
    aria-busy="true"
    className="space-y-5 sm:space-y-6"
  >
    <div className="flex items-center justify-between gap-3">
      <div className="space-y-2">
        <SkeletonBlock className="h-4 w-36" />
        <SkeletonBlock className="h-3 w-52 max-w-full" />
      </div>
      <SkeletonBlock className="h-9 w-32 rounded-xl" />
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-5 w-20 rounded-full" />
          </div>
          <SkeletonBlock className="h-6 w-32" />
          <SkeletonBlock className="h-2 w-full rounded-full" />
          <div className="flex items-center justify-end gap-2 pt-1">
            <SkeletonBlock className="h-8 w-20 rounded-lg" />
            <SkeletonBlock className="h-8 w-20 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const BudgetsSkeleton: React.FC = () => (
  <div
    data-testid="view-skeleton-budgets"
    aria-busy="true"
    className="space-y-5 sm:space-y-6"
  >
    <div className="card p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <SkeletonBlock className="h-4 w-48" />
        <SkeletonBlock className="h-8 w-28 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-3 rounded-xl bg-sunken/60 border border-subtle space-y-2">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-5 w-28" />
          </div>
        ))}
      </div>
    </div>

    <div className="card p-4 sm:p-5 space-y-3">
      <SkeletonBlock className="h-4 w-44" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="p-3 rounded-xl border border-subtle space-y-2">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-4 w-32" />
            <SkeletonBlock className="h-7 w-20 rounded-lg" />
          </div>
          <SkeletonBlock className="h-2 w-full rounded-full" />
        </div>
      ))}
    </div>
  </div>
);
