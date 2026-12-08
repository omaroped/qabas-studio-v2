'use client';
import React from 'react';
import { Sparkles } from 'lucide-react';
import { useAssistant } from '@/lib/editor/agent/assistant';
import { useEditorStore } from '@/lib/editor/store';
import { useT } from '@/lib/i18n';

export const AssistantButton: React.FC<{ rail?: boolean }> = ({ rail = false }) => {
  const t = useT();
  const { open, setOpen, busy } = useAssistant();
  return (
    <button data-testid="assistant-open" onClick={() => {
      if (rail && !open) {
        const editor = useEditorStore.getState();
        if (editor.focusMode) editor.toggleFocusMode();
        editor.setWorkspacePanel('library');
      }
      setOpen(!open);
    }} title={t('AI assistant')} aria-label={t('AI assistant')} aria-expanded={open} aria-controls={open ? 'studio-assistant' : undefined}
      className={rail ? 'studio-rail-assistant' : 'studio-icon-btn'}>
      <Sparkles aria-hidden="true" className={`h-5 w-5 ${busy ? 'animate-pulse' : ''}`} />
      {rail && <span>{t('Assistant')}</span>}
    </button>
  );
};

