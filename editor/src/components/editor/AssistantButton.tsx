'use client';
import React from 'react';
import { Sparkles } from 'lucide-react';
import { useAssistant } from '@/lib/editor/assistant';
import { useT } from '@/lib/i18n';
import { HOSTED } from '@/lib/hosted/mode';

export const AssistantButton: React.FC = () => {
  const t = useT();
  const { open, setOpen, busy } = useAssistant();
  return (
    <button data-testid="assistant-open" onClick={() => setOpen(!open)} title={t(HOSTED ? 'AI assistant (your own key)' : 'AI assistant (Antigravity)')}
      className={`h-8 px-2.5 rounded-md flex items-center gap-1.5 text-[12px] border ${open ? 'bg-black text-white border-black' : 'border-[var(--studio-border)] hover:border-neutral-400'}`}>
      <Sparkles className={`h-3.5 w-3.5 ${busy ? 'animate-pulse' : ''}`} /> {t('AI')}
    </button>
  );
};

