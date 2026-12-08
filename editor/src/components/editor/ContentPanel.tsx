'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Upload, Wand2, ClipboardCopy, ExternalLink, ChevronDown, ChevronUp, Shuffle, CalendarDays } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { useContent, ReviewStatus } from '@/lib/content/store';
import { ContentPost, CONTENT_TYPES, fullCaption, postText, styleFor } from '@/lib/content/content';
import { styleById, STYLE_AR } from '@/lib/styles/presets';
import { useT, useLang, plural } from '@/lib/i18n';
import { toast } from '@/hooks/use-toast';
import { PanelHeader } from './LeftDock';

// Content library: paste what the content AI wrote → check it → one click makes a designed post.

const TYPE_LABEL: Record<string, string> = {
  bayt: 'Bayt', qissat_qasida: 'Story of a poem', kalima: 'Arabic word', furuq: 'Word differences', nusiba_khata: 'Misattributed',
  akmil: 'Complete the bayt', muqarana: 'Two poets', hikma: 'Wisdom', sual: 'Question', story_quiz: 'Story quiz', story_ayah: 'Story ayah', story: 'Story',
};
const NEXT: Record<ReviewStatus, ReviewStatus> = { needs_checking: 'checked', checked: 'wrong', wrong: 'needs_checking' };

export const ContentPanel: React.FC = () => {
  const t = useT();
  const ar = useLang((st) => st.lang) === 'ar';
  const { posts, review, loaded, lastImport, day, type, search, fetch, importText, setStatus, makePost, restyle, makeDay, issues, setFilter } = useContent();
  const selectPost = useEditorStore((s) => s.selectPost);
  const [importOpen, setOpen] = useState<boolean | null>(null);
  const open = importOpen ?? (loaded && posts.length === 0);
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!loaded) fetch().catch((e) => console.error('Content panel: loading the library failed', e)); }, [loaded, fetch]);

  const days = useMemo(() => [...new Set(posts.map((p) => p.day))].sort((a, b) => a - b), [posts]);
  const withIssues = useMemo(() => new Map(posts.map((p) => [p.id, issues(p)])), [posts, issues]);
  const filtered = posts.filter((p) => {
    if (day !== 'all' && String(p.day) !== day) return false;
    if (type !== 'all' && p.type !== type) return false;
    if (search.trim() && !`${postText(p)} ${p.poet ?? ''} ${p.theme ?? ''} ${p.id}`.includes(search.trim())) return false;
    return true;
  });
  const count = (st: ReviewStatus) => posts.filter((p) => (review[p.id]?.status ?? 'needs_checking') === st).length;
  const problems = posts.filter((p) => withIssues.get(p.id)?.some((i) => i.severity === 'error')).length;

  // a failed request or file read: say so instead of leaving an unhandled rejection
  const failed = (title: string, e: unknown) => {
    console.error(`Content panel: ${title}`, e);
    toast({ title: t(title), description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
  };
  const doImport = async (text: string) => {
    try {
      const r = await importText(text);
      if (r.ok) { toast({ title: t('Imported {a} new, {u} updated', { a: r.added, u: r.updated }) }); setRaw(''); setOpen(false); }
      else toast({ title: t('Nothing imported'), description: r.errors[0] });
    } catch (e) { failed('Nothing imported', e); }
  };
  const onFile = async (f: File | undefined) => {
    try { if (f) await doImport(await f.text()); }
    catch (e) { failed('Nothing imported', e); }
    finally { if (fileRef.current) fileRef.current.value = ''; }
  };

  const make = async (p: ContentPost) => {
    setBusy(p.id);
    try {
      const r = await makePost(p.id);
      if (r) toast({ title: t('Post made in “{s}”', { s: ar ? STYLE_AR[styleFor(p)]?.name ?? styleFor(p) : styleById(styleFor(p)).name }), description: r.hidden.length ? t('Hidden (nothing for them in this content): {r}', { r: r.hidden.join(', ') }) : undefined });
    } catch (e) { failed('Could not make the post', e); }
    finally { setBusy(null); }
  };
  const other = async (p: ContentPost) => {
    setBusy(p.id);
    try { const r = await restyle(p.id); if (r) toast({ title: t('Now in “{s}” (Ctrl+Z to go back)', { s: ar ? STYLE_AR[r.style]?.name ?? r.style : styleById(r.style).name }) }); }
    catch (e) { failed('Could not change the style', e); }
    finally { setBusy(null); }
  };
  const wholeDay = async (d: number) => {
    setBusy(`day-${d}`);
    try { const r = await makeDay(d); toast({ title: t('Day {n}: {m} posts made', { n: d, m: r.made.length }), description: r.skipped.length ? t('Skipped (fix their problems first): {s}', { s: r.skipped.join(', ') }) : undefined }); }
    catch (e) { failed('Could not make the posts of this day', e); }
    finally { setBusy(null); }
  };
  const copy = async (p: ContentPost) => {
    try { await navigator.clipboard.writeText(fullCaption(p)); toast({ title: t('Caption copied') }); }
    catch (e) { console.error('Clipboard write failed', e); toast({ title: t('Could not copy — select the text and copy it') }); }
  };

  return (
    <div className="h-full flex flex-col">
      <PanelHeader
        title={t('Content')}
        subtitle={`${plural('{n} posts', posts.length)} · ${plural('{n} days', days.length)}`}
        action={<Button data-testid="content-toggle-import" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setOpen(!open)}><Upload className="h-3 w-3 me-1" /> {t('Import')} {open ? <ChevronUp className="h-3 w-3 ms-1" /> : <ChevronDown className="h-3 w-3 ms-1" />}</Button>}
      />
      {open && (
        <div className="p-3 border-b border-[var(--studio-border)] space-y-2 bg-[var(--studio-panel-bg)]">
          <div className="text-[11px] text-[var(--studio-muted)] leading-snug">{t('Paste the whole reply of the content AI (with its ```json blocks), or upload the file.')}</div>
          <textarea data-testid="content-paste" dir="auto" value={raw} onChange={(e) => setRaw(e.target.value)} rows={6}
            className="w-full text-[11px] font-mono rounded border border-[var(--studio-border)] bg-white p-2 resize-y" placeholder='```json { "day": 1, "posts": [ … ] } ```' />
          <div className="flex gap-2">
            <Button data-testid="content-import" size="sm" className="h-7 text-xs flex-1" disabled={!raw.trim()} onClick={() => doImport(raw)}>{t('Import')}</Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => fileRef.current?.click()}><Upload className="h-3 w-3 me-1" /> {t('File')}</Button>
            <input ref={fileRef} data-testid="content-file" type="file" accept=".json,.md,.txt,.csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
          {lastImport && (
            <div data-testid="content-import-result" className="text-[11px] leading-snug">
              {t('Imported {a} new, {u} updated', { a: lastImport.added, u: lastImport.updated })}
              {lastImport.errors.map((e, i) => <div key={i} className="text-rose-700">{e}</div>)}
            </div>
          )}
        </div>
      )}
      {posts.length > 0 && (
        <div className="p-3 border-b border-[var(--studio-border)] space-y-2">
          <div data-testid="content-summary" className="flex flex-wrap gap-1.5 text-[10px]">
            <span className="px-1.5 py-0.5 rounded border bg-emerald-50 text-emerald-700 border-emerald-200">✅ {count('checked')}</span>
            <span className="px-1.5 py-0.5 rounded border bg-amber-50 text-amber-700 border-amber-200">⚠️ {count('needs_checking')}</span>
            <span className="px-1.5 py-0.5 rounded border bg-rose-50 text-rose-700 border-rose-200">❌ {count('wrong')}</span>
            {problems > 0 && <span className="px-1.5 py-0.5 rounded border bg-rose-600 text-white border-rose-600">{plural('{n} with problems', problems)}</span>}
          </div>
          <div className="flex gap-2">
            <select data-testid="content-day" value={day} onChange={(e) => setFilter({ day: e.target.value })} className="h-7 text-xs bg-white border border-[var(--studio-border)] rounded px-1 flex-1">
              <option value="all">{t('All days')}</option>
              {days.map((d) => <option key={d} value={String(d)}>{t('Day {n}', { n: d })}</option>)}
            </select>
            <select value={type} onChange={(e) => setFilter({ type: e.target.value })} className="h-7 text-xs bg-white border border-[var(--studio-border)] rounded px-1 flex-1">
              <option value="all">{t('All types')}</option>
              {CONTENT_TYPES.map((ty) => <option key={ty} value={ty}>{t(TYPE_LABEL[ty])}</option>)}
            </select>
          </div>
          {day !== 'all' && (
            <Button data-testid="content-make-day" size="sm" variant="outline" className="h-7 text-xs w-full" disabled={busy === `day-${day}`} onClick={() => wholeDay(Number(day))}>
              <CalendarDays className="h-3 w-3 me-1" /> {t('Make every post of day {n}', { n: day })}
            </Button>
          )}
          <Input placeholder={t('Search text, poet, theme…')} value={search} onChange={(e) => setFilter({ search: e.target.value })} className="h-7 text-xs" />
        </div>
      )}
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-3">
          {loaded && posts.length === 0 && <div className="text-center text-xs text-[var(--studio-muted)] py-6">{t('No content yet. Import the first days.')}</div>}
          {filtered.map((p) => {
            const st = review[p.id]?.status ?? 'needs_checking';
            const made = review[p.id]?.postIds ?? [];
            const iss = withIssues.get(p.id) ?? [];
            const blocked = iss.some((i) => i.severity === 'error');
            const preview = postText(p).split('\n').slice(0, 2).join('\n');
            return (
              <div key={p.id} data-testid={`content-card-${p.id}`} className={`rounded-lg border bg-white p-3 space-y-2 ${blocked ? 'border-rose-300' : 'border-[var(--studio-border)]'}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono text-[var(--studio-muted)] bg-black/[0.04] px-1.5 py-0.5 rounded">{p.id}</span>
                  <button data-testid={`content-status-${p.id}`} onClick={() => setStatus(p.id, NEXT[st]).catch((e) => failed('Could not save the review status', e))} title={t('Click to cycle review status')}
                    className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${st === 'checked' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : st === 'wrong' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                    {st === 'checked' ? '✅ ' + t('Checked') : st === 'wrong' ? '❌ ' + t('Wrong') : '⚠️ ' + t('Needs Checking')}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1 text-[10px]">
                  <span className="px-1.5 py-0.5 rounded bg-[var(--qabas-ink)] text-white">{t(TYPE_LABEL[p.type] ?? p.type)}</span>
                  {p.theme && <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-900/80" dir="rtl">{p.theme}</span>}
                  {p.confidence && <span className={`px-1.5 py-0.5 rounded border ${p.confidence.includes('عالية') ? 'border-emerald-200 text-emerald-700' : 'border-amber-300 text-amber-800'}`} dir="rtl">{p.confidence}</span>}
                </div>
                <p dir="rtl" className="text-xs font-serif leading-relaxed text-neutral-900 whitespace-pre-line">{preview}</p>
                <div className="text-[10px] text-[var(--studio-muted)] truncate" dir="rtl">{[p.poet, p.bahr, p.source].filter(Boolean).join(' · ')}</div>
                {iss.length > 0 && (
                  <ul data-testid={`content-issues-${p.id}`} className="space-y-0.5">
                    {iss.map((i, k) => <li key={k} className={`text-[10px] leading-snug ${i.severity === 'error' ? 'text-rose-700' : 'text-amber-800'}`}>{i.severity === 'error' ? '⛔ ' : '⚠️ '}{i.message}</li>)}
                  </ul>
                )}
                <div className="pt-1 flex items-center gap-1.5 border-t border-[var(--studio-border)]">
                  <Button data-testid={`content-make-${p.id}`} size="sm" className="h-6 text-[11px] px-2" disabled={blocked || busy === p.id} onClick={() => make(p)} title={blocked ? t('Fix the problems first') : undefined}>
                    <Wand2 className="h-3 w-3 me-1" /> {t('Make post')}
                  </Button>
                  <Button data-testid={`content-caption-${p.id}`} size="sm" variant="outline" className="h-6 text-[11px] px-2" onClick={() => copy(p)}><ClipboardCopy className="h-3 w-3 me-1" /> {t('Caption')}</Button>
                  {made.length > 0 && (
                    <Button data-testid={`content-restyle-${p.id}`} size="sm" variant="outline" className="h-6 text-[11px] px-1.5" disabled={busy === p.id} onClick={() => other(p)} title={t('Another style')}>
                      <Shuffle className="h-3 w-3" />
                    </Button>
                  )}
                  {made.length > 0 && (
                    <Button size="sm" variant="ghost" className="h-6 text-[11px] px-1.5 ms-auto" onClick={() => selectPost(made[made.length - 1])} title={t('Open the post made from this')}>
                      <ExternalLink className="h-3 w-3 me-1" /> {plural('{n} made', made.length)}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
};
