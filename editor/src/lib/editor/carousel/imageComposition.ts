import { FORMAT_DIMENSIONS, type PostFormat } from '../types';

export const IMAGE_LAYOUTS = ['cover', 'editorial', 'quote', 'photo', 'closing'] as const;
export type ImageLayout = (typeof IMAGE_LAYOUTS)[number];
const FORMATS = ['feed', 'grid', 'square', 'story', 'reel'] as const satisfies readonly PostFormat[];
const LOOKS = ['paper', 'ink'] as const;
const MAX_SLIDES = 20;
const MAX_TITLE = 100;
const MAX_BODY = 600;

export const IMAGE_COMPOSITION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'slides'],
  properties: {
    title: { type: 'string', maxLength: MAX_TITLE, description: 'Project title.' },
    format: { type: 'string', enum: FORMATS },
    look: { type: 'string', enum: LOOKS, description: 'Paper and sepia, or deep ink and warm cream.' },
    slides: {
      type: 'array', minItems: 1, maxItems: MAX_SLIDES,
      items: {
        type: 'object', additionalProperties: false, required: ['layout', 'title'],
        properties: {
          layout: { type: 'string', enum: IMAGE_LAYOUTS, description: 'Photo uses a library photo ID; cover may include one.' },
          title: { type: 'string', maxLength: MAX_TITLE, description: 'Main editable text. For a quote, the quote itself.' },
          body: { type: 'string', maxLength: MAX_BODY, description: 'Optional supporting text or attribution. Preserve supplied wording and marks.' },
          photoId: { type: 'string', maxLength: 80, description: 'Exact ID from list_photos. Available on cover and photo layouts.' },
        },
      },
    },
  },
} as const;

export interface ImageSlide { layout: ImageLayout; title: string; body: string; photoId?: string }
export interface ImageComposition {
  title: string;
  format: (typeof FORMATS)[number];
  look: (typeof LOOKS)[number];
  slides: ImageSlide[];
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, length: number, label: string, optional = false): string {
  if (value === undefined && optional) return '';
  if (typeof value !== 'string' || value.length > length || (!optional && !value.trim())) {
    throw new Error(`${label} must be ${optional ? 'at most' : 'between 1 and'} ${length} characters.`);
  }
  return value;
}

export function parseImageComposition(input: unknown): ImageComposition {
  if (!record(input)) throw new Error('Send an image composition object.');
  const title = text(input.title, MAX_TITLE, 'Project title').trim();
  const format = FORMATS.find((f) => f === (input.format ?? 'feed'));
  const look = LOOKS.find((l) => l === (input.look ?? 'paper'));
  if (!format || !Object.hasOwn(FORMAT_DIMENSIONS, format)) throw new Error('Unknown image format.');
  if (!look) throw new Error('The look must be paper or ink.');
  if (!Array.isArray(input.slides) || !input.slides.length || input.slides.length > MAX_SLIDES) throw new Error('An image composition needs 1 to 20 slides.');
  const slides = input.slides.map((entry, i): ImageSlide => {
    const name = `Slide ${i + 1}`;
    if (!record(entry)) throw new Error(`${name} must be an object.`);
    const layout = IMAGE_LAYOUTS.find((k) => k === entry.layout);
    if (!layout) throw new Error(`${name} has an unknown layout.`);
    const heading = text(entry.title, MAX_TITLE, `${name} title`);
    const body = text(entry.body, MAX_BODY, `${name} body`, true);
    const photoId = text(entry.photoId, 80, `${name} photo ID`, true);
    if ((photoId && (!['cover', 'photo'].includes(layout) || !/^[a-zA-Z0-9_-]+$/.test(photoId))) || (layout === 'photo' && !photoId)) {
      throw new Error(`${name}: select a library photo ID for the photo layout, or use a text layout.`);
    }
    return { layout, title: heading, body, ...(photoId ? { photoId } : {}) };
  });
  return { title, format, look, slides };
}
