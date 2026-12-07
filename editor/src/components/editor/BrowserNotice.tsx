'use client';

import React, { useEffect, useState } from 'react';
import { WifiOff, HardDrive, X } from 'lucide-react';
import { HOSTED } from '@/lib/hosted/mode';
import { useT } from '@/lib/i18n';
import { downloadBackup } from '@/lib/editor/persistence/backup';
import { useEditorStore } from '@/lib/editor/store';
import { toast } from '@/hooks/use-toast';

const SEEN_KEY = 'qabas-browser-notice-v1';

// Web edition only: say once where work is kept, and say when the connection drops.
// Editing keeps working offline because posts live in this browser; only the AI needs the network.
export const BrowserNotice: React.FC = () => {
  const t = useT();
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [showSaved, setShowSaved] = useState(() => {
    if (!HOSTED || typeof window === 'undefined') return false;
    try { return !localStorage.getItem(SEEN_KEY); } catch (e) { console.warn('localStorage unavailable', e); return true; }
  });
  useEffect(() => {
    const on = () => setOffline(false), off = () => setOffline(true);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  const dismiss = () => {
    setShowSaved(false);
    try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { console.warn('localStorage unavailable', e); }
  };
  if (!HOSTED || (!offline && !showSaved)) return null;
  return (
    <div data-testid="browser-notice" role="status" className="flex items-center gap-2 px-3 py-1.5 text-[11.5px] border-b border-[var(--studio-border)] bg-amber-50 text-amber-950">
      {offline ? <>
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span>{t('You are offline. Your edits are still saved in this browser; the AI assistant needs a connection.')}</span>
      </> : <>
        <HardDrive className="h-3.5 w-3.5 shrink-0" />
        {/* a phone gets one short line, so the post is not pushed down the first screen */}
        <span className="sm:hidden">{t('Saved in this browser only.')}</span>
        <span className="hidden sm:inline">{t('Your posts are saved in this browser only. Clearing site data deletes them — keep a backup.')}</span>
        <button data-testid="browser-notice-backup" className="underline font-medium shrink-0" onClick={() => {
          downloadBackup(useEditorStore.getState().posts).then(({ leftOutFonts }) => {
            if (leftOutFonts.length) toast({ title: t('Backup saved'), description: `${t('Fonts left out (their licence does not allow copying)')}: ${leftOutFonts.join(', ')}` });
          }, (e) => {
            console.error('Backup failed', e);
            toast({ title: t('Could not save the backup'), description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
          });
        }}>
          <span className="sm:hidden">{t('Back up')}</span><span className="hidden sm:inline">{t('Save a backup now')}</span>
        </button>
        <button data-testid="browser-notice-close" className="ms-auto p-0.5 rounded hover:bg-amber-100" aria-label={t('Close')} onClick={dismiss}><X className="h-3.5 w-3.5" /></button>
      </>}
    </div>
  );
};
