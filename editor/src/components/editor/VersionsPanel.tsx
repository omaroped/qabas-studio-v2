'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RotateCcw, Trash2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useEditorStore } from '@/lib/editor/store';
import { useT, tr, plural } from '@/lib/i18n';
import { MAX_NAME, MAX_VERSIONS, type VersionMeta } from '@/lib/editor/persistence/versions';
import { deleteVersion, listVersions, restoreVersion, saveVersion, versionTarget } from '@/lib/editor/persistence/versionActions';

const when = (at: number) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Left dock: save the open post (or its whole carousel set) as a named version, and put any version back. */
export const VersionsPanel: React.FC = () => {
  const t = useT();
  const post = useEditorStore((s) => s.posts.find((p) => p.id === s.currentPostId));
  const target = versionTarget(post);
  const key = target?.key;
  const [loaded, setLoaded] = useState<{ key: string; items: VersionMeta[] }>({ key: '', items: [] });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{ key: string; id: string } | null>(null);
  const list = loaded.key === key ? loaded.items : [];
  const confirmId = confirm && confirm.key === key ? confirm.id : null;

  const refresh = useCallback(async () => {
    if (!key) return;
    try { setLoaded({ key, items: await listVersions(key) }); }
    catch (e) { console.error('Could not load versions', e); toast({ title: tr('Could not load versions'), description: e instanceof Error ? e.message : String(e), variant: 'destructive' }); }
  }, [key]);
  useEffect(() => {
    if (!key) return;
    let live = true;
    listVersions(key).then((items) => { if (live) setLoaded({ key, items }); }, (e) => { console.error('Could not load versions', e); });
    return () => { live = false; };
  }, [key]);

  const fail = (title: string, e: unknown) => {
    console.error(title, e);
    toast({ title: t(title), description: e instanceof Error ? t(e.message) : String(e), variant: 'destructive' });
  };
  const onSave = async () => {
    if (busy || !post) return;
    setBusy(true);
    try {
      await saveVersion(name.trim() || t('Version {time}', { time: when(Date.now()) }));
      setName('');
      await refresh();
      toast({ title: t('Version saved') });
    } catch (e) { fail('Could not save the version', e); }
    finally { setBusy(false); }
  };
  const onRestore = async (v: VersionMeta) => {
    if (!key || busy) return;
    setBusy(true);
    try {
      const n = await restoreVersion(key, v.id);
      toast({ title: t('Restored "{name}"', { name: v.name }), description: n > 1 ? plural('{n} slide(s) restored — Ctrl+Z undoes it', n) : t('Ctrl+Z undoes it') });
    } catch (e) { fail('Could not restore the version', e); }
    finally { setBusy(false); }
  };
  const onRemove = async (v: VersionMeta) => {
    if (!key) return;
    if (confirmId !== v.id) { setConfirm({ key, id: v.id }); return; }
    setConfirm(null);
    try { await deleteVersion(key, v.id); await refresh(); }
    catch (e) { fail('Could not remove the version', e); }
  };

  return (
    <div className="flex flex-col min-h-0 flex-1" data-testid="versions-panel">
      <div className="px-3 py-2.5 border-b border-[var(--studio-border)]">
        <div className="text-sm font-semibold">{t('Versions')}</div>
        <div className="text-[10px] text-[var(--studio-muted)]">{target?.isSet ? t('Saves every slide of this carousel set') : t('Saves this post as it is now')}</div>
      </div>
      <div className="p-3 space-y-2 border-b border-[var(--studio-border)]">
        <Input data-testid="version-name" value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void onSave(); }} placeholder={t('Name (optional)')} className="h-8 text-xs" aria-label={t('Version name')} />
        <Button data-testid="version-save" onClick={() => void onSave()} disabled={busy || !post} className="w-full h-8 text-xs" size="sm">{t('Save version')}</Button>
      </div>
      <ScrollArea className="flex-1 min-h-0">
        {list.length === 0 && <p className="p-3 text-[11px] text-[var(--studio-muted)]" data-testid="versions-empty">{t('No saved versions yet. Save one before a big change.')}</p>}
        <ul className="p-2 space-y-1.5" data-testid="versions-list">
          {list.map((v) => (
            <li key={v.id} data-testid="version-row" className="rounded-md border border-[var(--studio-border)] bg-white px-2.5 py-2 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate" data-testid="version-row-name">{v.name}</div>
                <div className="text-[10px] text-[var(--studio-muted)]">{when(v.at)}{v.slides ? ` · ${plural('{n} slide(s)', v.slides)}` : ''}</div>
              </div>
              <Button variant="outline" size="sm" className="h-7 px-2 text-[11px] gap-1" data-testid="version-restore" disabled={busy} onClick={() => void onRestore(v)} aria-label={t('Restore this version')}>
                <RotateCcw className="h-3 w-3" />{t('Restore')}
              </Button>
              <Button variant="ghost" size="sm" className={`h-7 px-1.5 text-[11px] ${confirmId === v.id ? 'text-red-700' : ''}`} data-testid="version-remove" onClick={() => void onRemove(v)} aria-label={t('Remove this version')}>
                {confirmId === v.id ? t('Sure?') : <Trash2 className="h-3 w-3" />}
              </Button>
            </li>
          ))}
        </ul>
        <p className="px-3 pb-3 text-[10px] text-[var(--studio-muted)]">{t('The newest {n} versions are kept.', { n: MAX_VERSIONS })}</p>
      </ScrollArea>
    </div>
  );
};
