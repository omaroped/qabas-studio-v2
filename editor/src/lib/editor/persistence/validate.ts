import { FORMAT_DIMENSIONS, type Post } from '../types';

import { MAX_PATH_POINTS } from '../canvas/freehand';
import { PHOTO_MASKS } from '../canvas/paint';
import { MAX_COLOR_TOKENS, validTokenName, validTokenColor } from '../colorTokens';

const TYPES = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter', 'seal', 'image', 'rule', 'dots', 'path']);
const TEXT = new Set(['verse', 'headline', 'paragraph', 'label', 'logo', 'footer', 'counter', 'seal']);
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function validPostId(id: string): boolean { return /^[a-zA-Z0-9_-]{1,160}$/.test(id); }

/** Validate documents at the write boundary. Preserve unknown fields for forward compatibility. */
export function validatePost(value: unknown, id?: string): asserts value is Post {
  if (!record(value) || typeof value.id !== 'string' || !validPostId(value.id) || (id && value.id !== id)) throw new Error('The post ID must match its file name.');
  if (typeof value.format !== 'string' || !Object.hasOwn(FORMAT_DIMENSIONS, value.format)) throw new Error('Unknown post format.');
  for (const key of ['title', 'styleId', 'textureId']) if (typeof value[key] !== 'string') throw new Error(`Missing post ${key}.`);
  if (!record(value.palette) || ['paper', 'ink', 'accent', 'muted'].some((k) => typeof (value.palette as Record<string, unknown>)[k] !== 'string')) throw new Error('Invalid post palette.');
  if (value.guides !== undefined && (!Array.isArray(value.guides) || value.guides.length > 100 ||
    new Set(value.guides.map((g) => record(g) ? g.id : undefined)).size !== value.guides.length ||
    value.guides.some((g) => !record(g) || typeof g.id !== 'string' || !validPostId(g.id) ||
      (g.axis !== 'x' && g.axis !== 'y') || !finite(g.at) || g.at < 0 || g.at > 100))) throw new Error('Invalid alignment guides.');
  const gradient = value.paperGradient;
  if (gradient !== undefined && (!record(gradient) || !validTokenColor(gradient.from) || !validTokenColor(gradient.to) || !finite(gradient.angle) || gradient.angle < 0 || gradient.angle > 360)) throw new Error('Invalid paper gradient.');
  const tokens = value.colorTokens;
  if (tokens !== undefined && (!record(tokens) || Object.keys(tokens).length > MAX_COLOR_TOKENS ||
    Object.entries(tokens).some(([name, color]) => !validTokenName(name) || !validTokenColor(color)))) throw new Error('Invalid named colours.');
  const tex = value.textureConfig;
  if (!record(tex) || !finite(tex.intensity) || !finite(tex.scale) || typeof tex.tint !== 'string' || typeof tex.blend !== 'string') throw new Error('Invalid texture settings.');
  const c = value.carousel;
  if (c !== undefined && (!record(c) || typeof c.id !== 'string' || !validPostId(c.id) || !Number.isInteger(c.index) || (c.index as number) < 0)) throw new Error('Invalid carousel slide settings.');
  if (!Array.isArray(value.elements) || value.elements.length > 500) throw new Error('A post must have an elements list with at most 500 items.');
  validateElements(value.elements);
}

/** Element checks shared by posts and studio components (validateComponentList). */
export function validateElements(elements: unknown[]): void {
  const ids = new Set<string>();
  for (const el of elements) {
    if (!record(el) || typeof el.id !== 'string' || !el.id || ids.has(el.id) || !TYPES.has(String(el.type))) throw new Error('Invalid or duplicate element ID/type.');
    ids.add(el.id);
    for (const key of ['x', 'y', 'width', 'height', 'rotation', 'opacity', 'zIndex']) if (!finite(el[key])) throw new Error(`Element ${el.id}: ${key} must be a finite number.`);
    if ((el.width as number) < 0 || (el.height as number) < 0) throw new Error(`Element ${el.id}: size cannot be negative.`);
    // Every numeric option must stay finite, including optional image and typography settings.
    for (const v of Object.values(el)) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`Element ${el.id}: invalid number.`);
    if (TEXT.has(String(el.type)) && (typeof el.text !== 'string' || typeof el.fontFamily !== 'string' || !finite(el.fontSize))) throw new Error(`Element ${el.id}: invalid text settings.`);
    // Track C: optional name, tashkeel colour, outline/shadow colours are text; arc is degrees
    for (const key of ['name', 'tashkeelColor', 'strokeColor', 'shadowColor']) if (el[key] !== undefined && typeof el[key] !== 'string') throw new Error(`Element ${el.id}: ${key} must be text.`);
    for (const key of ['strokeWidth', 'shadowBlur', 'shadowX', 'shadowY', 'arc', 'tashkeelDistance']) if (el[key] !== undefined && !finite(el[key])) throw new Error(`Element ${el.id}: ${key} must be a number.`);
    if (el.textWrap !== undefined && !['balance', 'pretty', 'wrap'].includes(String(el.textWrap))) throw new Error(`Element ${el.id}: textWrap is balance, pretty or wrap.`);
    if (el.kashida !== undefined && typeof el.kashida !== 'boolean') throw new Error(`Element ${el.id}: kashida is true or false.`);
    if (el.type === 'path' && (!Array.isArray(el.points) || el.points.length < 2 || el.points.length > MAX_PATH_POINTS ||
      el.points.some((p) => !Array.isArray(p) || p.length !== 2 || p.some((v) => !finite(v) || v < 0 || v > 100)) ||
      typeof el.color !== 'string' || !finite(el.thickness) || el.thickness <= 0 || el.thickness > 300)) throw new Error('Invalid freehand path.');
    if (el.type === 'path' && el.parts !== undefined && (!Array.isArray(el.parts) || !el.parts.length || el.parts.length > 64 || el.parts.some((p) => !p || typeof p !== 'object' ||
      typeof p.d !== 'string' || p.d.length > 20000 || !/^M[MLCQZ\d .-]*$/.test(p.d) || (p.fill !== undefined && typeof p.fill !== 'string') ||
      (p.stroke !== undefined && typeof p.stroke !== 'string') || (p.thickness !== undefined && (!finite(p.thickness) || p.thickness < 0 || p.thickness > 300))))) throw new Error('Invalid drawing.');
    if (el.type === 'image' && typeof el.src !== 'string') throw new Error(`Element ${el.id}: invalid image source.`);
    if (el.type === 'dots' && (!Number.isInteger(el.count) || (el.count as number) < 0 || (el.count as number) > 100)) throw new Error('Dots count must be between 0 and 100.');
    if (el.colorToken !== undefined && (typeof el.colorToken !== 'string' || !validTokenName(el.colorToken) || typeof el.color !== 'string' || el.type === 'image')) throw new Error('Invalid element colour token.');
    if (el.maskShape !== undefined && (el.type !== 'image' || typeof el.maskShape !== 'string' || !Object.hasOwn(PHOTO_MASKS, el.maskShape))) throw new Error('Invalid photo mask.');
    const link = el.component;
    if (link !== undefined && (!record(link) || typeof link.id !== 'string' || !validPostId(link.id) || typeof link.part !== 'string' || !link.part || (link.instance !== undefined && (typeof link.instance !== 'string' || !validPostId(link.instance))))) throw new Error(`Element ${el.id}: invalid component link.`);
  }
}

/** The studio's component list (data/components.json): each one a name and its parts (full elements). */
export function validateComponentList(value: unknown): asserts value is { components: unknown[] } {
  if (!record(value) || !Array.isArray(value.components) || value.components.length > 500) throw new Error('Send { components: [...] } with at most 500 components.');
  const ids = new Set<string>();
  for (const c of value.components) {
    if (!record(c) || typeof c.id !== 'string' || !validPostId(c.id) || ids.has(c.id)) throw new Error('Invalid or duplicate component ID.');
    ids.add(c.id);
    if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 80) throw new Error(`Component ${c.id}: the name must be 1 to 80 characters.`);
    if (!finite(c.createdAt) || !finite(c.updatedAt)) throw new Error(`Component ${c.id}: createdAt and updatedAt must be numbers.`);
    if (!Array.isArray(c.parts) || !c.parts.length || c.parts.length > 50) throw new Error(`Component ${c.id}: it needs 1 to 50 parts.`);
    validateElements(c.parts);
  }
  const families = new Map(value.components.map((c) => [c.id, c]));
  const names = new Map<string, Set<string>>();
  for (const component of value.components) {
    const v = component.variant;
    if (v === undefined) continue;
    if (!record(v) || typeof v.family !== 'string' || typeof v.name !== 'string' || !v.name.trim() || v.name.length > 48 || !finite(v.scale) || v.scale < 0.25 || v.scale > 4) throw new Error('Invalid component variant.');
    const root = families.get(v.family);
    if (!root || root.id === component.id || root.variant || root.parts.length !== component.parts.length ||
      !component.parts.every((p: Record<string, unknown>) => root.parts.some((q: Record<string, unknown>) => q.id === p.id && q.type === p.type))) throw new Error('Invalid variant family or parts.');
    const used = names.get(v.family) ?? new Set<string>();
    const name = v.name.trim().toLowerCase();
    if (used.has(name)) throw new Error('Duplicate variant name.');
    used.add(name);
    names.set(v.family, used);
  }
  const notes = value.comments;
  if (notes !== undefined) {
    if (!Array.isArray(notes) || notes.length > 500) throw new Error('Comments must be a list with at most 500 items.');
    for (const n of notes) {
      if (!record(n) || typeof n.id !== 'string' || typeof n.text !== 'string' || !finite(n.x) || !finite(n.y) || !finite(n.at) || !Array.isArray(n.replies)) throw new Error('Invalid comment.');
      if (n.replies.some((r) => !record(r) || typeof r.text !== 'string' || !finite(r.at))) throw new Error(`Comment ${n.id}: invalid reply.`);
    }
  }
}
