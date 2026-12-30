import React from 'react';

export interface FinFlowLogoProps extends React.SVGProps<SVGSVGElement> {
  /** Optional className for sizing inside brand containers. */
  className?: string;
}

/**
 * Minimal geometric dual-flow ledger logomark for FinFlow.
 * Flat vector geometry in Sovereign Obsidian & Warm Brass + calm emerald accent.
 */
export const FinFlowLogo: React.FC<FinFlowLogoProps> = ({
  className = 'w-5 h-5',
  ...props
}) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
    {...props}
  >
    <rect x="5" y="5" width="4" height="22" rx="2" fill="var(--color-accent-text, #E5C483)" />
    <rect x="12" y="5" width="15" height="4" rx="2" fill="var(--color-accent-solid, #C89B4B)" />
    <rect x="12" y="14" width="11" height="4" rx="2" fill="var(--color-income-text, #6BCB97)" />
    <rect x="12" y="23" width="5.5" height="4" rx="2" fill="var(--color-text-muted, #A5A196)" />
  </svg>
);
