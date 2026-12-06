'use client';

import { useT } from '@/lib/i18n';
import React, { useEffect, useState } from 'react';
import { Check, Loader2, AlertCircle, Download, RotateCcw } from 'lucide-react';
import { saveState, onSaveState, retrySaves, downloadRecovery } from '@/lib/editor/persistence/sync';

function useSaveStatus() {
  const [, force] = useState(0);
  useEffect(() => onSaveState(() => force((n) => n + 1)), []);
  return saveState;
}

export const SaveIndicator: React.FC = () => {
  const state = useSaveStatus(), t = useT();
  const Icon = state.error ? AlertCircle : state.pending ? Loader2 : Check;
  return <span data-testid="save-state" role="status" aria-live="polite" title={state.error || undefined} className={`text-[11px] flex items-center gap-1 ${state.error ? 'text-red-700' : 'text-[var(--studio-muted)]'}`}>
    <Icon aria-hidden="true" className={`h-3 w-3 ${state.pending && !state.error ? 'animate-spin' : ''}`} />{t(state.error ? 'Not saved' : state.pending ? 'Saving…' : 'Saved')}
  </span>;
};

export const SaveRecovery: React.FC = () => {
  const state = useSaveStatus(), t = useT();
  if (!state.error) return null;
  return <div data-testid="save-recovery" role="alert" className="studio-recovery">
    <div className="flex-1 min-w-0"><strong>{t(state.conflict ? 'This post changed elsewhere' : 'Your changes are waiting to save')}</strong><p>{t(state.conflict ? 'Download a recovery copy before reloading. The newer saved post has been kept.' : 'Keep this tab open. We will retry automatically, or you can retry now.')}</p></div>
    {!state.conflict && <button data-testid="retry-save" onClick={retrySaves}><RotateCcw className="h-4 w-4" />{t('Retry save')}</button>}
    <button data-testid="download-recovery" onClick={downloadRecovery}><Download className="h-4 w-4" />{t('Recovery copy')}</button>
  </div>;
};
