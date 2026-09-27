'use client';

import { tr } from '@/lib/i18n';
import React, { useEffect, useState } from 'react';
import { Check, Loader2, AlertCircle } from 'lucide-react';
import { saveState, onSaveState, flushSaves } from '@/lib/editor/sync';

export const SaveIndicator: React.FC = () => {
  const [, force] = useState(0);
  useEffect(() => {
    const off = onSaveState(() => force((n) => n + 1));
    const before = () => flushSaves();
    window.addEventListener('beforeunload', before);
    return () => { off(); window.removeEventListener('beforeunload', before); };
  }, []);
  if (saveState.error) return <span data-testid="save-state" className="text-[11px] text-red-600 flex items-center gap-1"><AlertCircle className="h-3 w-3" /> {tr('Not saved')}</span>;
  if (saveState.pending) return <span data-testid="save-state" className="text-[11px] text-[var(--studio-muted)] flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> {tr('Saving…')}</span>;
  return <span data-testid="save-state" className="text-[11px] text-[var(--studio-muted)] flex items-center gap-1"><Check className="h-3 w-3" /> {tr('Saved')}</span>;
};
