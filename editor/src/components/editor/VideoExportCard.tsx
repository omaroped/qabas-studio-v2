'use client';

import { useState } from 'react';
import { Film } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n';
import { VIDEO_MAX_SECONDS, VIDEO_MIN_SECONDS } from '@/lib/editor/export/videoSettings';

export function VideoExportCard({ disabled, onExport }: {
  disabled: boolean;
  onExport: (seconds: number, audio: File | null) => Promise<void>;
}) {
  const t = useT();
  const [seconds, setSeconds] = useState('10');
  const [audio, setAudio] = useState<File | null>(null);
  const [encoding, setEncoding] = useState(false);

  return (
    <form className="bg-white rounded-md border border-[var(--studio-border)] p-3 space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setEncoding(true);
        try { await onExport(Number(seconds), audio); }
        finally { setEncoding(false); }
      }}>
      <p className="text-xs font-medium">{t('Reel / Story MP4')} <span dir="ltr" className="font-normal text-[var(--studio-muted)]">· 1080×1920</span></p>
      <label className="flex items-center justify-between gap-2 text-xs">
        {t('Duration (seconds)')}
        <input data-testid="video-duration" type="number" inputMode="numeric" min={VIDEO_MIN_SECONDS} max={VIDEO_MAX_SECONDS}
          required disabled={disabled || encoding} value={seconds} onChange={(event) => setSeconds(event.currentTarget.value)}
          className="h-9 w-20 rounded border border-[var(--studio-border)] bg-white px-2 text-base" />
      </label>
      <label className="block space-y-1 text-xs">
        <span>{t('Audio file (optional)')}</span>
        <input data-testid="video-audio" type="file" accept=".mp3,.m4a,.wav,.ogg,.opus,.flac,audio/*"
          disabled={disabled || encoding} onChange={(event) => setAudio(event.currentTarget.files?.[0] ?? null)}
          className="block w-full min-w-0 text-xs file:me-2 file:min-h-9 file:rounded file:border-0 file:px-2" />
      </label>
      <Button data-testid="export-video" type="submit" variant="outline" disabled={disabled || encoding} className="w-full h-9 text-xs">
        <Film aria-hidden="true" className="h-4 w-4 me-1.5" />
        {t(encoding ? 'Exporting video…' : 'Export MP4')}
      </Button>
    </form>
  );
}
