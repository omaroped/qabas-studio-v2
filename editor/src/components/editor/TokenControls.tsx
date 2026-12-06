'use client';

import { useState } from 'react';
import { useEditorStore } from '@/lib/editor/store';
import { tokenOwner, validTokenColor, validTokenName, MAX_COLOR_TOKENS } from '@/lib/editor/colorTokens';
import { useT } from '@/lib/i18n';
import type { AnyElement, Post } from '@/lib/editor/types';

const field = 'min-w-0 h-8 rounded border border-[var(--studio-border)] bg-transparent px-2 text-xs';

export function TokenControls({ post, element }: { post: Post; element?: AnyElement }) {
  const t = useT();
  const owner = useEditorStore((s) => tokenOwner(post, s.posts));
  const [name, setName] = useState('');
  const [value, setValue] = useState('#222222');
  const tokens = owner.colorTokens ?? {};
  const entries = Object.entries(tokens);

  function save(key: string, color: string) {
    const s = useEditorStore.getState();
    const current = s.currentPost();
    if (!current || current.id !== owner.id || !validTokenName(key) || !validTokenColor(color)) return;
    if (current.colorTokens?.[key] === color) return;
    s.updatePost({ colorTokens: { ...current.colorTokens, [key]: color } });
  }

  return <div className="space-y-2 text-xs">
    {element && 'color' in element && <label className="flex items-center justify-between gap-2">
      {t('Element colour')}
      <select className={field} data-testid="token-binding" value={element.colorToken ?? ''} onChange={(event) => {
        const key = event.target.value;
        useEditorStore.getState().updateElement(element.id, { colorToken: key || undefined, color: tokens[key] ?? element.color });
      }}>
        <option value="">{t('Fixed colour')}</option>
        {element.colorToken && !Object.hasOwn(tokens, element.colorToken) && <option value={element.colorToken}>{element.colorToken} ({t('Unavailable')})</option>}
        {entries.map(([key]) => <option key={key}>{key}</option>)}
      </select>
    </label>}
    {owner.id !== post.id ? <button className={field} type="button" onClick={() => useEditorStore.getState().selectPost(owner.id)}>{t('Edit series colours')}</button> : <>
      {post.carousel && <p className="text-[var(--studio-muted)]">{t('These colours are shared by all slides in this series.')}</p>}
      {entries.map(([key, color]) => <label key={key} className="flex items-center justify-between gap-2">
        <span className="truncate" dir="auto">{key}</span>
        <input aria-label={key} type="color" value={color} data-testid="token-swatch" className="h-8 w-12" onChange={(e) => save(key, e.target.value)} />
      </label>)}
      <form className="flex items-center gap-1" onSubmit={(event) => {
        event.preventDefault();
        const key = name.trim();
        if (entries.length >= MAX_COLOR_TOKENS || !validTokenName(key) || Object.hasOwn(tokens, key)) return;
        save(key, value);
        setName('');
      }}>
        <input className={field + ' flex-1'} aria-label={t('Token name')} placeholder={t('Token name')} dir="auto" maxLength={48} value={name} onChange={(e) => setName(e.target.value)} />
        <input aria-label={t('New token colour')} type="color" className="h-8 w-8" value={value} onChange={(e) => setValue(e.target.value)} />
        <button type="submit" className={field + ' disabled:opacity-50'} disabled={!validTokenName(name.trim()) || Object.hasOwn(tokens, name.trim()) || entries.length >= MAX_COLOR_TOKENS}>{t('Add')}</button>
      </form>
    </>}
  </div>;
}
