import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Shield,
} from 'lucide-react';
import { apiRequest, setAuthSession } from '../lib/api';

function TelemetryTopologyCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    let animId;
    const resize = () => {
      const parent = canvas.parentElement;
      canvas.width = parent ? parent.clientWidth : window.innerWidth;
      canvas.height = parent ? parent.clientHeight : window.innerHeight;
    };
    resize();

    const count = 28;
    const nodes = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.22,
      r: i % 7 === 0 ? 2.6 : 1.5,
      highlight: i % 7 === 0,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        if (!prefersReduced) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < 0 || a.x > canvas.width) a.vx *= -1;
          if (a.y < 0 || a.y > canvas.height) a.vy *= -1;
        }
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 165) {
            ctx.strokeStyle = `rgba(0, 200, 255, ${((1 - dist / 165) * 0.14).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.highlight ? 'rgba(0, 200, 255, 0.72)' : 'rgba(132, 147, 170, 0.35)';
        ctx.fill();
      }

      if (!prefersReduced) {
        animId = requestAnimationFrame(draw);
      }
    };

    window.addEventListener('resize', resize);
    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" aria-hidden="true" />;
}

export function LoginPage({ onAuthenticated }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [status, setStatus] = useState({ type: 'idle', message: '' });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setStatus({ type: 'error', message: 'Enter both email and password.' });
      return;
    }
    setSubmitting(true);
    setStatus({ type: 'pending', message: 'Signing in...' });
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, remember_me: rememberMe }),
      });
      setAuthSession(res.access_token, res.user, rememberMe);
      setStatus({ type: 'success', message: `Signed in as ${res.user.full_name}` });
      onAuthenticated(res.user);
    } catch (err) {
      setStatus({ type: 'error', message: err.message || 'Sign in failed. Check your email and password.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#080D18] text-[#EAF2FF] grid grid-cols-1 lg:grid-cols-12">
      <section className="hidden lg:flex lg:col-span-7 relative flex-col justify-between p-12 border-r border-white/[0.08] bg-[#060A14] overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(132,147,170,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(132,147,170,0.04) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <TelemetryTopologyCanvas />

        <div className="relative z-10 flex items-center gap-3">
          <div className="h-9 w-9 rounded bg-[#111B2D] border border-[#00C8FF]/40 flex items-center justify-center">
            <Shield className="h-5 w-5 text-[#00C8FF]" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-[0.2em] text-[#EAF2FF]">THREATINTEL</span>
            <p className="text-[10px] font-mono-tabular text-[#8493AA] tracking-widest">
              THREAT INTELLIGENCE DASHBOARD
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#111B2D] border border-white/[0.08] text-[11px] font-mono-tabular text-[#00C8FF]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00D68F]" />
            RULE-BASED CTI WORKSPACE • NON-AI
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-[#EAF2FF] leading-tight">
            Collect threat feeds, validate indicators, and build defensive blocklists.
          </h1>
          <p className="text-sm text-[#8493AA] leading-relaxed">
            A SOC analyst workspace for parsing IOC feeds, deduplicating indicators across sources, and scoring priority using configurable rules.
          </p>

          <div className="border border-white/[0.09] rounded-md bg-[#0A1020]/90 divide-y divide-white/[0.07] text-xs">
            <div className="grid grid-cols-3 px-4 py-2.5">
              <span className="text-[#8493AA]">Feed Formats</span>
              <span className="col-span-2 font-mono-tabular text-[#EAF2FF]">STIX 2.0/2.1, CSV, JSON, Plain TXT</span>
            </div>
            <div className="grid grid-cols-3 px-4 py-2.5">
              <span className="text-[#8493AA]">Supported IOCs</span>
              <span className="col-span-2 font-mono-tabular text-[#EAF2FF]">IPv4, IPv6, Domain, URL, MD5, SHA1, SHA256, Email</span>
            </div>
            <div className="grid grid-cols-3 px-4 py-2.5">
              <span className="text-[#8493AA]">Correlation</span>
              <span className="col-span-2 font-mono-tabular text-[#EAF2FF]">Multi-feed overlap rules &amp; syntax validation</span>
            </div>
            <div className="grid grid-cols-3 px-4 py-2.5">
              <span className="text-[#8493AA]">Exports</span>
              <span className="col-span-2 font-mono-tabular text-[#EAF2FF]">TXT, CSV, JSON blocklists and PDF reports</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] font-mono-tabular text-[#5C6C84] border-t border-white/[0.07] pt-5">
          <span>THREATINTEL SOC WORKSPACE</span>
          <span>RULE-BASED PROCESSING</span>
        </div>
      </section>

      <section className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-[#080D18]">
        <div className="w-full max-w-[380px]">
          <div className="lg:hidden flex items-center gap-2.5 mb-8">
            <div className="h-8 w-8 rounded bg-[#111B2D] border border-[#00C8FF]/40 flex items-center justify-center">
              <Shield className="h-4 w-4 text-[#00C8FF]" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-[0.18em]">THREATINTEL</p>
              <p className="text-[10px] font-mono-tabular text-[#8493AA]">THREAT INTELLIGENCE DASHBOARD</p>
            </div>
          </div>

          <div className="border border-white/[0.11] rounded-md bg-[#0D1423] p-6 sm:p-7 shadow-2xl">
            <div className="pb-4 mb-5 border-b border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#EAF2FF]">Sign in to ThreatIntel SOC</h2>
                <p className="text-xs text-[#8493AA] mt-0.5">Enter your analyst email and password</p>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold bg-[#00D68F]/10 text-[#00D68F] border border-[#00D68F]/25">
                LOCAL AUTH
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="soc-email" className="block text-[11px] font-medium uppercase tracking-wider text-[#8493AA] mb-1.5">
                  Analyst Email
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-[#5C6C84] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="soc-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="analyst@threatintel.sec"
                    className="w-full h-10 pl-9 pr-3 rounded bg-[#080D18] border border-white/[0.14] text-xs font-mono-tabular text-[#EAF2FF] placeholder:text-[#5C6C84] focus:border-[#00C8FF] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="soc-password" className="block text-[11px] font-medium uppercase tracking-wider text-[#8493AA] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#5C6C84] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="soc-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-10 pl-9 pr-10 rounded bg-[#080D18] border border-white/[0.14] text-xs font-mono-tabular text-[#EAF2FF] placeholder:text-[#5C6C84] focus:border-[#00C8FF] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8493AA] hover:text-[#EAF2FF] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs pt-0.5">
                <label className="inline-flex items-center gap-2 text-[#8493AA] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-white/20 bg-[#080D18]"
                  />
                  Keep me signed in (7 days)
                </label>
              </div>

              {status.type !== 'idle' && (
                <div
                  role="status"
                  className={`rounded px-3 py-2 text-xs flex items-center gap-2 border ${
                    status.type === 'error'
                      ? 'bg-[#FF4560]/10 border-[#FF4560]/30 text-[#FF4560]'
                      : status.type === 'success'
                      ? 'bg-[#00D68F]/10 border-[#00D68F]/30 text-[#00D68F]'
                      : 'bg-[#00C8FF]/10 border-[#00C8FF]/30 text-[#00C8FF]'
                  }`}
                >
                  {status.type === 'error' ? (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  )}
                  <span>{status.message}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 rounded bg-[#00C8FF] hover:bg-[#19D1FF] text-[#080D18] font-semibold text-xs tracking-wide inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-white/[0.07] text-[11px] text-[#5C6C84] flex items-center justify-between font-mono-tabular">
              <span>SOC ANALYST WORKSPACE</span>
              <span>NON-AI</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
