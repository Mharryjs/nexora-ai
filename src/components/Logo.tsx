import { useEffect, useState } from 'react';
import { cn } from '../lib/api';
import { useSite } from '../contexts/SiteContext';

const FALLBACK = '/images/logo.png';

export default function Logo({ size = 36, glow = false, className = '' }: { size?: number; glow?: boolean; className?: string }) {
  const { site } = useSite();
  const [src, setSrc] = useState(FALLBACK);
  useEffect(() => {
    setSrc(site.logo_url || FALLBACK);
  }, [site.logo_url]);
  return (
    <img
      src={src}
      alt="NEXORA AI"
      width={size}
      height={size}
      className={cn('inline-block shrink-0 object-contain', className)}
      style={{
        width: size,
        height: size,
        boxShadow: glow ? '0 0 28px rgba(80, 190, 255, 0.28)' : undefined,
      }}
    />
  );
}

export function Mark({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-label="NEXORA AI" className="shrink-0">
      <defs>
        <linearGradient id={`nx-ring-${size}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5ee7ff" />
          <stop offset="55%" stopColor="#7c6bff" />
          <stop offset="100%" stopColor="#d946ef" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="40" r="30" fill="#07090e" stroke={`url(#nx-ring-${size})`} strokeWidth="3" />
      <path d="M26 52 L34 28 L46 46 L54 28 L54 52" fill="none" stroke={`url(#nx-ring-${size})`} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  const { site } = useSite();
  const name = site.app_name || 'NEXORA AI';
  const parts = name.match(/^(.*?)(?:\s+(AI))?$/i);
  const lead = parts?.[1] || name;
  const rest = parts?.[2] || '';
  return (
    <span className="font-display text-[15px] font-semibold tracking-[-0.03em] text-white">
      {compact ? name : <>{lead || name}{rest ? <span className="text-white/55 font-medium"> {rest}</span> : null}</>}
    </span>
  );
}
