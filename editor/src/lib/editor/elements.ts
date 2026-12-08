import { AnyElement, BaseElement, PostFormat, Post, Palette, TextureConfig } from './types';
import { v4 as uuid } from 'uuid';

let zCounter = 1;

export function uid(): string {
  return uuid().slice(0, 8);
}

function base(partial: Partial<BaseElement> & { type: BaseElement['type'] }): BaseElement {
  return {
    id: uid(),
    x: 50, y: 50, width: 80, height: 10,
    rotation: 0, opacity: 1, zIndex: zCounter++,
    ...partial,
  };
}

export function verse(opts: Partial<AnyElement> & { text: string }): AnyElement {
  return {
    ...base({ type: 'verse', width: 80, height: 20 }),
    fontFamily: '"thmanyah serif display", serif',
    fontSize: 64,
    fontSizeAuto: true,
    lineHeight: 1.8,
    letterSpacing: 0,
    fontWeight: 400,
    textAlign: 'center',
    color: '#2b2b2b',
    baytLayout: 'stacked',
    ...opts,
  } as AnyElement;
}

export function headline(opts: Partial<AnyElement> & { text: string }): AnyElement {
  return {
    ...base({ type: 'headline', width: 86, height: 18 }),
    fontFamily: '"Aref Ruqaa", serif',
    fontSize: 120,
    fontSizeAuto: false,
    lineHeight: 1.3,
    letterSpacing: 0,
    fontWeight: 700,
    textAlign: 'center',
    color: '#1a1a1a',
    ...opts,
  } as AnyElement;
}

export function paragraph(opts: Partial<AnyElement> & { text: string }): AnyElement {
  return {
    ...base({ type: 'paragraph', width: 78, height: 30 }),
    fontFamily: '"thmanyah serif display", serif',
    fontSize: 36,
    fontSizeAuto: false,
    lineHeight: 1.9,
    letterSpacing: 0,
    fontWeight: 400,
    textAlign: 'justify',
    color: '#2b2b2b',
    ...opts,
  } as AnyElement;
}

export function label(opts: Partial<AnyElement> & { text: string }): AnyElement {
  return {
    ...base({ type: 'label', width: 40, height: 4 }),
    fontFamily: '"Inter", sans-serif',
    fontSize: 14,
    fontSizeAuto: false,
    lineHeight: 1.2,
    letterSpacing: 6,
    fontWeight: 500,
    textAlign: 'center',
    color: '#3a3a3a',
    ...opts,
  } as AnyElement;
}

export function logo(opts: Partial<AnyElement> & { text: string }): AnyElement {
  return {
    ...base({ type: 'logo', width: 14, height: 4 }),
    fontFamily: 'OYMandisa', // the font the قبس logo was drawn from
    fontSize: 22,
    fontSizeAuto: false,
    lineHeight: 1.2,
    letterSpacing: 1,
    fontWeight: 500,
    textAlign: 'center',
    color: '#1a1a1a',
    variant: 'text',
    ...opts,
  } as AnyElement;
}

export function footer(opts: Partial<AnyElement> & { text: string }): AnyElement {
  return {
    ...base({ type: 'footer', width: 40, height: 4 }),
    fontFamily: '"Inter", sans-serif',
    fontSize: 13,
    fontSizeAuto: false,
    lineHeight: 1.2,
    letterSpacing: 4,
    fontWeight: 400,
    textAlign: 'center',
    color: '#6a6a6a',
    ...opts,
  } as AnyElement;
}

export function counter(opts: Partial<AnyElement>): AnyElement {
  return {
    ...base({ type: 'counter', width: 12, height: 4 }),
    fontFamily: '"Inter", sans-serif',
    fontSize: 14,
    fontSizeAuto: false,
    lineHeight: 1.2,
    letterSpacing: 2,
    fontWeight: 500,
    textAlign: 'center',
    color: '#3a3a3a',
    text: '01 / 11',
    ...opts,
  } as AnyElement;
}

export function rule(opts: Partial<AnyElement>): AnyElement {
  return {
    ...base({ type: 'rule', width: 60, height: 0.3 }),
    color: '#3a3a3a',
    thickness: 1,
    ...opts,
  } as AnyElement;
}

export function dots(opts: Partial<AnyElement>): AnyElement {
  return {
    ...base({ type: 'dots', width: 30, height: 3 }),
    count: 11,
    activeIndex: 0,
    color: '#cfcfcf',
    activeColor: '#000000',
    ...opts,
  } as AnyElement;
}

export function seal(opts: Partial<AnyElement> & { text: string }): AnyElement {
  return {
    ...base({ type: 'seal', width: 10, height: 10 }),
    fontFamily: '"Reem Kufi", sans-serif',
    fontSize: 18,
    color: '#1a1a1a',
    ringColor: '#1a1a1a',
    background: 'transparent',
    ...opts,
  } as AnyElement;
}

export function imageSlot(opts: Partial<AnyElement>): AnyElement {
  return {
    ...base({ type: 'image', width: 100, height: 40 }),
    src: '',
    fit: 'cover',
    objectPosition: 'center',
    fadeMask: true,
    borderRadius: 0,
    ...opts,
  } as AnyElement;
}

// Brand text used across all sample posts (per copyright rule, our own brand + our own text)
export const BRAND = 'قَبَس';

export function makePost(styleId: string, palette: Palette, elements: AnyElement[], format: PostFormat = 'feed', textureId = 'laid-paper', textureConfig?: TextureConfig): Post {
  return {
    id: uid(),
    title: 'Untitled post',
    format,
    styleId,
    textureId,
    textureConfig: textureConfig || { tint: '#3a3a3a', intensity: 0.18, scale: 1, blend: 'multiply' },
    palette,
    elements,
  };
}
