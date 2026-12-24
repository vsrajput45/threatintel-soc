import React, { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

const SEVERITY_STYLES = {
  CRITICAL: 'bg-[#FF4560]/12 text-[#FF4560] border-[#FF4560]/30',
  HIGH: 'bg-[#FFB020]/12 text-[#FFB020] border-[#FFB020]/30',
  MEDIUM: 'bg-[#00C8FF]/12 text-[#00C8FF] border-[#00C8FF]/30',
  LOW: 'bg-[#00D68F]/12 text-[#00D68F] border-[#00D68F]/30',
  INFO: 'bg-[#8493AA]/12 text-[#8493AA] border-[#8493AA]/30',
};

export function SeverityBadge({ severity }) {
  const key = (severity || 'INFO').toUpperCase();
  const cls = SEVERITY_STYLES[key] || SEVERITY_STYLES.INFO;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold tracking-wider border ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-xs bg-current" aria-hidden="true" />
      {key}
    </span>
  );
}

export function IOCTypeBadge({ type }) {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-medium bg-[var(--bg-secondary)] text-[var(--text-primary)] border border-[var(--border-default)]">
      {type}
    </span>
  );
}

export function ValidationBadge({ status }) {
  const s = (status || 'VALID').toUpperCase();
  const map = {
    VALID: 'bg-[#00D68F]/10 text-[#00D68F] border-[#00D68F]/25',
    PRIVATE_IP: 'bg-[#FFB020]/10 text-[#FFB020] border-[#FFB020]/25',
    WHITELISTED: 'bg-[#4169FF]/12 text-[#7AA2FF] border-[#4169FF]/25',
    MALFORMED: 'bg-[#FF4560]/10 text-[#FF4560] border-[#FF4560]/25',
  };
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-medium border ${map[s] || map.VALID}`}>
      {s}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const p = (priority || 'STANDARD').toUpperCase();
  if (p === 'HIGH_PRIORITY') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold bg-[#FF4560]/12 text-[#FF4560] border border-[#FF4560]/30">
        HIGH PRIORITY
      </span>
    );
  }
  if (p === 'ELEVATED') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-semibold bg-[#FFB020]/12 text-[#FFB020] border border-[#FFB020]/30">
        ELEVATED
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono-tabular font-medium bg-transparent text-[var(--text-secondary)] border border-[var(--border-subtle)]">
      STANDARD
    </span>
  );
}

export function FeedStatusBadge({ status }) {
  const s = (status || 'IDLE').toUpperCase();
  const map = {
    ACTIVE: 'bg-[#00D68F]/10 text-[#00D68F] border-[#00D68F]/25',
    SYNCING: 'bg-[#00C8FF]/10 text-[#00C8FF] border-[#00C8FF]/25',
    ERROR: 'bg-[#FF4560]/10 text-[#FF4560] border-[#FF4560]/25',
    IDLE: 'bg-[#8493AA]/10 text-[var(--text-secondary)] border-[var(--border-subtle)]',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold border ${map[s] || map.IDLE}`}>
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${s === 'SYNCING' ? 'animate-pulse' : ''}`} aria-hidden="true" />
      {s}
    </span>
  );
}

export function RiskScoreMeter({ score }) {
  const val = Math.max(0, Math.min(100, Number(score) || 0));
  const color =
    val >= 82 ? '#FF4560' : val >= 62 ? '#FFB020' : val >= 38 ? '#00C8FF' : '#00D68F';
  return (
    <div className="inline-flex items-center gap-2 min-w-[82px]">
      <div className="w-12 h-1.5 rounded-xs bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-hidden">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${val}%`, backgroundColor: color }}
        />
      </div>
      <span className="font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)]">
        {val}
      </span>
    </div>
  );
}

export function AnimatedCounter({ value, duration = 550 }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (prefersReduced) {
      setDisplay(target);
      return;
    }
    let startTime = null;
    let rafId;
    const startVal = 0;

    const tick = (now) => {
      if (!startTime) startTime = now;
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + (target - startVal) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  return <span className="tabular-nums">{display.toLocaleString()}</span>;
}

export function CopyIOCButton({ value }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e) => {
    e.stopPropagation();
    if (!value) return;
    navigator.clipboard?.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? 'Copied' : `Copy ${value}`}
      aria-label={`Copy ${value}`}
      className="inline-flex items-center gap-1 px-1 py-0.5 rounded text-[var(--text-secondary)] hover:text-[#00C8FF] transition-colors shrink-0 cursor-pointer"
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-[#00D68F]" />
          <span className="text-[10px] font-mono-tabular text-[#00D68F]">Copied</span>
        </>
      ) : (
        <Copy className="h-3 w-3" />
      )}
    </button>
  );
}

export function SkeletonCard({ className = '' }) {
  return (
    <div className={`soc-card rounded-md p-3.5 animate-pulse ${className}`}>
      <div className="h-2.5 w-24 rounded bg-[var(--text-secondary)]/15 mb-3" />
      <div className="h-6 w-16 rounded bg-[var(--text-secondary)]/20 mb-2" />
      <div className="h-2 w-28 rounded bg-[var(--text-secondary)]/10" />
    </div>
  );
}
