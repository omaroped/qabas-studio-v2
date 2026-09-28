'use client';

import { create } from 'zustand';
import { Post, AnyElement, ElementRole } from './types';
import { styleById } from '../styles/presets';
import { makePost } from './elements';

export interface ScholarInfo {
  id: string;
  nameAr: string;
  nameEn: string;
  archiveLabel: string;
  defaultPhoto?: string;
}

export type QuoteStatus = 'checked' | 'needs_checking' | 'wrong';

export interface QuoteItem {
  id: number;
  scholarId?: string;
  category: string;
  source: string;
  arabic: string;
  english: string;
  status: QuoteStatus;
}

export function formatArabicQuoteWithHighlight(text: string): string {
  if (!text) return '';
  if (text.includes('==')) return text; // already contains highlight markers
  // Auto-highlight the clause after the first "،" or "؛"
  const match = text.match(/^([^،؛]+[،؛]\s*)([^،؛]+)([،؛].*|$)/);
  if (match) {
    const before = match[1];
    const clause = match[2].trim();
    const after = match[3];
    return `${before}==${clause}==${after}`;
  }
  return text;
}

const SCHOLAR_STYLES = new Set(['scholar-portrait', 'scholar-side', 'podcast-circle', 'scholar-card']);

export function applyQuoteToPost(post: Post, quote: QuoteItem, scholar?: ScholarInfo): Post {
  let targetPost = { ...post };
  if (!SCHOLAR_STYLES.has(targetPost.styleId)) {
    const style = styleById('scholar-portrait');
    targetPost = makePost('scholar-portrait', style.palette, style.buildElements(targetPost.format), targetPost.format, style.defaultTextureId);
  }

  const sNameAr = scholar?.nameAr || (quote.scholarId === 'dr-nayef' ? 'د. نايف بن نهار' : 'الشيخ عبد العزيز الطريفي');
  const sNameEn = scholar?.nameEn || (quote.scholarId === 'dr-nayef' ? 'Dr. Nayef Bin Nahar' : 'Sheikh Abdulaziz Al-Tarefe');
  const sArchive = scholar?.archiveLabel || (quote.scholarId === 'dr-nayef' ? 'NAYEF ARCHIVE • مركز ابن خلدون' : 'TAREFE ARCHIVE • دُرَرُ الطَّرِيفِي');

  const highlightedArabic = formatArabicQuoteWithHighlight(quote.arabic);
  // the photo follows the scholar: when the quote is by someone else than the post showed, their photo comes with it
  const sid = scholar?.id || quote.scholarId || 'al-tarefe';
  const oldScholar = (targetPost.elements.find((e) => e.role === 'scholar') as { text?: string } | undefined)?.text;
  const scholarChanged = oldScholar !== sNameAr;

  const updatedElements = targetPost.elements.map((el) => {
    const updated = { ...el } as AnyElement;
    if (updated.role === 'quote' && 'text' in updated) {
      updated.text = highlightedArabic;
    } else if (updated.role === 'translation' && 'text' in updated) {
      updated.text = quote.english;
    } else if (updated.role === 'category' && 'text' in updated) {
      updated.text = `${quote.category} •`; // • is in the pill's font (◆ is not)
    } else if (updated.role === 'source' && 'text' in updated) {
      updated.text = quote.source;
    } else if (updated.role === 'scholar' && 'text' in updated) {
      updated.text = sNameAr;
    } else if (updated.role === 'scholar-latin' && 'text' in updated) {
      updated.text = sNameEn;
    } else if (updated.role === 'archive' && 'text' in updated) {
      updated.text = sArchive;
    } else if (updated.type === 'image' && (updated.role === 'portrait' || /-default$/.test((updated as { src?: string }).src ?? '')) && scholarChanged) {
      (updated as { src: string }).src = `/api/photos/file/${sid}-default`;
    }
    return updated;
  });

  return {
    ...targetPost,
    title: quote.arabic.replace(/[ً-ْٰ]/g, '').slice(0, 30),
    elements: updatedElements,
  };
}

interface QuotesState {
  scholars: ScholarInfo[];
  quotes: QuoteItem[];
  loading: boolean;
  selectedScholarId: string;
  search: string;
  selectedCategory: string;
  fetchQuotes: () => Promise<void>;
  updateStatus: (scholarId: string, id: number, status: QuoteStatus) => Promise<void>;
  setSelectedScholarId: (id: string) => void;
  setSearch: (s: string) => void;
  setSelectedCategory: (c: string) => void;
}

export const useQuotesStore = create<QuotesState>((set, get) => ({
  scholars: [],
  quotes: [],
  loading: false,
  selectedScholarId: 'all',
  search: '',
  selectedCategory: 'all',

  fetchQuotes: async () => {
    set({ loading: true });
    try {
      const res = await fetch('/api/quotes');
      const data = await res.json();
      set({ scholars: data.scholars || [], quotes: data.quotes || [] });
    } catch (err) {
      console.error('Failed to load quotes:', err);
    } finally {
      set({ loading: false });
    }
  },

  updateStatus: async (scholarId: string, id: number, status: QuoteStatus) => {
    // Optimistic update
    set((state) => ({
      quotes: state.quotes.map((q) => (q.id === id && (q.scholarId || 'al-tarefe') === scholarId ? { ...q, status } : q)),
    }));
    try {
      await fetch('/api/quotes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scholarId, id, status }),
      });
    } catch (err) {
      console.error('Failed to update quote status:', err);
    }
  },

  setSelectedScholarId: (selectedScholarId) => set({ selectedScholarId }),
  setSearch: (search) => set({ search }),
  setSelectedCategory: (selectedCategory) => set({ selectedCategory }),
}));
