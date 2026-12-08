'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Smartphone, Loader2, Copy, Check } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { qrModules, qrSvgPath } from '@/lib/qr';

interface PairInfo { active: boolean; joinUrl: string | null; expires: number | null; phones: number; agent: string; error?: string }

/** "Use it on your phone": shows a QR code the phone scans once. The phone then opens this studio through a private
 *  link and its assistant runs on this computer's agent (Claude Code / Antigravity sign-in) — no key on the phone. */
export const PhonePairing: React.FC<{ agent: 'claude-code' | 'agy' }> = ({ agent }) => {
  const t = useT();
  const [info, setInfo] = useState<PairInfo | null>(null);
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = () => fetch('/api/pair').then((r) => r.json()).then((j: PairInfo) => {
    setInfo(j);
    if (!j.expires) setJoinUrl(null); // used by a phone, expired, or sharing stopped
  }).catch((e) => console.warn('pairing status failed', e));
  useEffect(() => { void load(); }, []);
  // while a code is on screen: notice when the phone joins (the code is then used up) and count down
  useEffect(() => {
    if (!joinUrl) return;
    const poll = setInterval(() => { void load(); }, 2500), tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [joinUrl]);

  const start = async () => {
    setBusy(true); setError(null); setCopied(false);
    try {
      const r = await fetch('/api/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent }) });
      const j = (await r.json()) as PairInfo;
      if (!r.ok || !j.joinUrl) throw new Error(j.error || `Error ${r.status}`);
      setInfo(j); setJoinUrl(j.joinUrl); setNow(Date.now());
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const stop = async () => {
    setBusy(true);
    try { setInfo(await fetch('/api/pair', { method: 'DELETE' }).then((r) => r.json())); setJoinUrl(null); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    if (!joinUrl) return;
    try { await navigator.clipboard.writeText(joinUrl); setCopied(true); }
    catch (e) { console.warn('copy failed', e); setError(t('Copy failed. Select the link and copy it.')); }
  };

  const qr = useMemo(() => {
    if (!joinUrl) return null;
    const modules = qrModules(joinUrl);
    return { size: modules.length + 8, path: qrSvgPath(modules) };
  }, [joinUrl]);
  const left = info?.expires ? Math.max(0, Math.round((info.expires - now) / 1000)) : 0;

  return (
    <section data-testid="phone-pairing" className="studio-pair">
      <header><Smartphone aria-hidden="true" className="h-4 w-4" /><strong>{t('Use it on your phone')}</strong>
        {!!info?.phones && <span data-testid="pair-phones" className="studio-pair-badge">{t('{n} phone connected', { n: info.phones })}</span>}
      </header>
      <p>{t('Scan once with the phone camera. The phone opens this studio through a private link, and the AI runs here on your signed-in account — no key on the phone.')}</p>
      {qr && (
        <div className="studio-pair-code">
          <svg data-testid="pair-qr" role="img" aria-label={t('Pairing QR code')} viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges">
            <rect width={qr.size} height={qr.size} fill="#fff" /><path d={qr.path} fill="var(--qabas-ink)" />
          </svg>
          <div className="studio-pair-meta">
            <span>{t('Works once, for {m}:{s}', { m: Math.floor(left / 60), s: String(left % 60).padStart(2, '0') })}</span>
            <button data-testid="pair-copy" onClick={copy} className="studio-pair-link">{copied ? <Check aria-hidden="true" className="h-3 w-3" /> : <Copy aria-hidden="true" className="h-3 w-3" />}{t(copied ? 'Copied' : 'Copy link')}</button>
            <input data-testid="pair-link" readOnly value={joinUrl!} dir="ltr" onFocus={(e) => e.currentTarget.select()} aria-label={t('Pairing link')} />
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <div className="studio-pair-actions">
        <button data-testid="pair-start" onClick={start} disabled={busy} className="studio-pair-primary">
          {busy && <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />}
          {t(busy && !info?.active ? 'Opening a private link…' : joinUrl ? 'New code' : info?.phones ? 'Pair another phone' : 'Show pairing code')}
        </button>
        {info?.active && <button data-testid="pair-stop" onClick={stop} disabled={busy} className="studio-pair-secondary">{t('Stop sharing')}</button>}
      </div>
      <p className="studio-pair-note">{t('Keep this computer on with the studio open. Stop sharing signs every phone out.')}</p>
    </section>
  );
};
