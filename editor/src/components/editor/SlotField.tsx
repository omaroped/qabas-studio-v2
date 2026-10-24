'use client';

import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { tr } from '@/lib/i18n';

// Inspector row: the template slot name of a text element (verse, poet, source…). Saved on Enter or when you leave the box.
export const SlotField: React.FC<{ value: string | undefined; onCommit: (slot: string | undefined) => void }> = ({ value, onCommit }) => {
  const [text, setText] = useState(value ?? '');
  const commit = () => { const v = text.trim(); if (v !== (value ?? '')) onCommit(v || undefined); };
  return (
    <div role="group" aria-label={tr('Template slot')} className="flex items-center justify-between gap-3">
      <Label className="text-[11px] text-[var(--studio-muted)] shrink-0">{tr('Template slot')}</Label>
      <Input
        data-testid="slot-input" aria-label={tr('Template slot')} value={text} placeholder={tr('e.g. verse')}
        onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
        className="h-7 text-xs w-36"
      />
    </div>
  );
};
