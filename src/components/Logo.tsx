import { cn } from '../lib/api';

/**
 * Electric neon "N" badge — the glowing circular NEXORA mark from the spec.
 * Pure SVG so it renders crisply at any size with an OLED-friendly glow.
 */
export function Mark({ size = 72, glow = false, className = '' }: { size?: number; glow?: boolean; className?: string }) {
  const id = `nx-neon-${size}`;
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-label="NEXORA AI" className={cn('shrink-0', className)}>
      <defs>
        <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#00f2fe" />
          <stop offset="55%" stopColor="#7aa6ff" />
          <stop offset="100%" stopColor="#9d4edd" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {glow && <circle cx="48" cy="48" r="42" fill="#00f2fe" opacity="0.14" />}
      <circle cx="48" cy="48" r="35" fill="#07090e" stroke={`url(#${id}-ring)`} strokeWidth="3.4" />
      <circle cx="48" cy="48" r="41" fill="none" stroke="#00f2fe" strokeOpacity="0.22" strokeWidth="1.2" />
      <g filter={`url(#${id}-glow)`}>
        <path d="M32 63 L36.5 33 L48 52 L59.5 33 L64 63" fill="none" stroke={`url(#${id}-ring)`} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  const name = 'NEXORA AI';
  const parts = name.match(/^(.*?)(?:\s+(AI))?$/i);
  const lead = parts?.[1] || name;
  const rest = parts?.[2] || '';
  return (
    <span className="font-display text-[15px] font-semibold tracking-[-0.03em] text-white">
      {compact ? name : <>{lead || name}{rest ? <span className="text-white/55 font-medium"> {rest}</span> : null}</>}
    </span>
  );
}

export default function Logo({ size = 36, glow = false, className = '' }: { size?: number; glow?: boolean; className?: string }) {
  return <Mark size={size} glow={glow} className={className} />;
}
