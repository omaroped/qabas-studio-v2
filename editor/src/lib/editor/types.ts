// Core types for the Social Studio editor

export type PostFormat = 'feed' | 'grid' | 'square' | 'story' | 'reel' | 'avatar';

export type ElementType =
  | 'verse'      // poetry bayt
  | 'headline'   // large display title
  | 'paragraph'  // body text / quote
  | 'label'      // tiny Latin small-caps label
  | 'logo'       // brand mark
  | 'seal'       // round/circular seal
  | 'footer'     // bottom footer text
  | 'image'      // image slot
  | 'path'       // freehand stroke
  | 'rule'       // horizontal hairline
  | 'dots'       // carousel pagination dots
  | 'counter';   // "01 / 11" page counter

export type ElementRole =
  | 'quote'
  | 'translation'
  | 'category'
  | 'source'
  | 'archive'
  | 'scholar'
  | 'scholar-latin'
  | 'portrait'
  | 'band'
  | 'divider'
  | 'background'
  | 'frame'
  | 'brand'
  | 'counter-label'
  | 'location-label'
  | 'poet'
  | 'theme'
  | 'seal-caption'
  | 'heading'        // imported content: title / the word being explained
  | 'body'           // imported content: meaning / explanation
  | 'ajuz'           // second hemistich when a style shows it separately
  | 'meta'           // small details line (metre, era)
  | 'topic-label'    // small Latin topic label
  | 'slide-counter'  // "[ 02 / 07 ]" on carousel slides
  | 'ornament';      // a small decorative mark (◆, ق monogram): not text to read, so no contrast check and it may overlap text

export type TextAlign = 'right' | 'center' | 'left' | 'justify';
/** Line breaking: balance = lines of even length, pretty = never one word alone on the last line, wrap = the browser's plain breaks. */
export type TextWrap = 'balance' | 'pretty' | 'wrap';
export type BaytLayout = 'stacked' | 'side-by-side';
export type ImageFit = 'cover' | 'contain';

export interface BaseElement {
  id: string;
  type: ElementType;
  role?: ElementRole;
  // Position & size as PERCENTAGE of canvas (0–100) so switching formats works
  x: number;
  y: number;
  width: number;   // percent of canvas width
  height: number;  // percent of canvas height (auto-sized elements ignore this)
  rotation: number;
  flipH?: boolean; // mirrored left-right (images and ornaments only, never text)
  flipV?: boolean; // mirrored top-bottom
  opacity: number;
  zIndex: number;
  locked?: boolean;
  hidden?: boolean;
  name?: string;   // the name shown in Layers (set by double-clicking it there)
  slot?: string;   // template field name on a text element (verse, poet, source…): a list fills it (lib/editor/templateFields.ts)
  stack?: string;     // auto-stack this element belongs to (Post.stacks; lib/editor/canvas/stack.ts)
  stackGap?: number;  // space above it in its stack, px at a 1080px-wide canvas
  colorToken?: string; // named foreground colour, resolved against the post or carousel library
  component?: { id: string; part: string; instance?: string }; // instance of a studio component (lib/editor/components.ts): its look comes from that part
}

/** Where a stack stays put when its texts grow or shrink. */
export type StackAnchor = 'top' | 'center' | 'bottom';
/** One auto-stack of a post. `pending`: made without a canvas (from a style), its gaps are measured on the first drawing. */
export interface PostStack { id: string; anchor: StackAnchor; pending?: boolean }

export interface TextElement extends BaseElement {
  type: 'verse' | 'headline' | 'paragraph' | 'label' | 'logo' | 'footer' | 'counter';
  text: string;
  fontFamily: string;
  // fontSize stored as px at a 1080px-wide canvas. Scaled at render time.
  fontSize: number;
  fontSizeAuto: boolean;
  lineHeight: number;
  letterSpacing: number;
  fontWeight: number;
  fontStyle?: 'normal' | 'italic';
  textAlign: TextAlign;
  color: string;        // hex
  baytLayout?: BaytLayout; // only for verse
  variant?: 'text' | 'round'; // for logo
  boxed?: boolean;       // draw a box around (inverted tag)
  boxBg?: string;
  boxColor?: string;
  boxBorder?: string;    // border colour / width (e.g. "1px solid #D4AF73")
  boxRadius?: number;    // border radius in px at 1080
  highlightColor?: string;   // ==highlight== bar colour: palette key or #hex (default: palette highlight)
  highlightHeight?: number;  // bar thickness, % of the line (default 37)
  highlightLift?: number;    // gap between the bar and the bottom of the line, % (default 8)
  hideTashkeel?: boolean;    // show the text without tashkeel (the saved text keeps it)
  shadow?: boolean;          // soft dark glow under the letters (for text over photos)
  tashkeelColor?: string;    // harakat, tanwin, shadda, sukun in their own colour (palette key or #hex); letters keep `color`
  tashkeelDistance?: number; // tashkeel moved further from the letters, in % of the font size (negative = closer); above go up, below go down
  strokeWidth?: number;      // outline around the letters, px at 1080 (0 / unset = none)
  strokeColor?: string;      // outline colour (palette key or #hex)
  shadowBlur?: number;       // custom shadow: blur, px at 1080 (any of the four set = custom shadow, replaces `shadow`)
  shadowX?: number;          // custom shadow: offset, px at 1080
  shadowY?: number;
  shadowColor?: string;      // custom shadow colour (#hex / #hexAA or palette key)
  textWrap?: TextWrap;       // how lines break (unset = automatic: Balanced for short centred text, No lone word for the rest)
  kashida?: boolean;         // justified Arabic lines are filled by stretching letters (tatweel ـ) instead of wide spaces; display only, the saved text never gets ـ
  arc?: number;              // headline / label only: bend the line into an arc, degrees (+ arches up, − sags down)
}

export interface ImageElement extends BaseElement {
  type: 'image';
  src: string;            // data URL or path
  fit: ImageFit;
  maskShape?: 'arch' | 'mihrab' | 'star';
  objectPosition: 'center' | 'top' | 'bottom';
  fadeMask: boolean;
  borderRadius: number;  // percent
  halo?: boolean;        // circle halo behind portrait
  haloColor?: string;    // halo fill color
  haloSize?: number;     // halo diameter as % of element width
  haloY?: number;        // halo vertical offset %
  shadow?: boolean;      // soft gaussian drop shadow behind portrait
  blur?: number;         // gaussian blur of the photo, px at a 1080px-wide canvas
  darken?: number;       // dark overlay over the photo, 0–100 %
  darkenColor?: string;  // overlay colour (default: palette paper)
  brightness?: number;   // photo filter, % (100 = unchanged)
  contrast?: number;     // photo filter, % (100 = unchanged)
  saturation?: number;   // photo filter, % (100 = unchanged)
  tint?: number;         // warm / old-paper tint, 0-100 %
  duotone?: boolean;     // map the photo onto two colours
  duoDark?: string;      // duotone shadow colour (#hex)
  duoLight?: string;     // duotone highlight colour (#hex)
  cropL?: number;        // crop: % of the photo cut from the left (non-destructive)
  cropT?: number;        // crop: % cut from the top
  cropR?: number;        // crop: % cut from the right
  cropB?: number;        // crop: % cut from the bottom
}

export interface RuleElement extends BaseElement {
  type: 'rule';
  color: string;
  thickness: number; // px at 1080 canvas
}

export interface DotsElement extends BaseElement {
  type: 'dots';
  count: number;
  activeIndex: number;
  color: string;
  activeColor: string;
}

export interface SealElement extends BaseElement {
  type: 'seal';
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  ringColor: string;
  background: string;
}

export type PathPoint = [number, number];
/** One piece of a vector drawing: absolute M L C Q Z path data in a 0–100 box. */
export interface PathPart { d: string; fill?: string; stroke?: string; thickness?: number }
export interface PathElement extends BaseElement {
  type: 'path';
  parts?: PathPart[]; // a vector drawing (from the assistant); when set, it is drawn instead of `points`
  points: PathPoint[]; // percentages within the element bounds
  color: string;
  thickness: number; // px at 1080 canvas
}

export type AnyElement =
  | PathElement
  | TextElement
  | ImageElement
  | RuleElement
  | DotsElement
  | SealElement;

export interface Palette {
  paper: string;
  ink: string;
  accent: string;
  muted: string;
  panel?: string;
  highlight?: string; // highlighter-bar color (falls back to a light tint of accent)
}

export interface TextureConfig {
  tint: string;
  intensity: number;
  scale: number;
  blend: string;
}

export interface CanvasGuide { id: string; axis: 'x' | 'y'; at: number }

export interface Post {
  guides?: CanvasGuide[];
  id: string;
  revision?: number; // disk revision, used to prevent a stale tab overwriting a newer save
  createdAt?: number;
  updatedAt?: number;
  title: string;
  format: PostFormat;
  styleId: string;
  textureId: string;
  textureConfig: TextureConfig;
  paperGradient?: { from: string; to: string; angle: number };
  colorTokens?: Record<string, string>; // shared by the slides in this carousel
  palette: Palette;
  elements: AnyElement[];
  presetId?: string | null;   // profile preset whose look this post has (null = the style's own colours)
  followProfile?: boolean;    // false = this post keeps its own look when the profile preset changes
  content?: { id: string; day: number; type: string }; // made from this content-library post (caption lives there)
  carousel?: { id: string; index: number }; // a slide of a carousel set (lib/editor/carousel/carousel.ts): set id + place in the set (0 = first)
  stacks?: PostStack[]; // auto-stacks: columns laid out again from the drawn text heights (lib/editor/canvas/stack.ts)
  comments?: PostComment[]; // notes pinned on the post (lib/editor/comments.ts): editor-only, never exported
}

export interface CommentReply { id: string; text: string; at: number }

/** A note pinned on a spot of the post. Its number is its place in the list, so deleting one (kept, marked deleted) renumbers nothing. */
export interface PostComment {
  id: string;
  text: string;
  at: number;                // written at (ms)
  x: number;                 // where it was pinned, % of the canvas (like elements: a format change keeps it in place)
  y: number;
  elementId?: string;        // pinned on this element: the pin follows it
  dx?: number;               // offset from that element's centre, % of the canvas
  dy?: number;
  replies: CommentReply[];
  resolved?: boolean;
  deleted?: boolean;         // hidden everywhere, kept in the file
}

export interface StylePreset {
  id: string;
  name: string;
  refId: string;       // reference image number (e.g. "01")
  description: string; // one line on what matches the reference
  defaultFormat: PostFormat;
  defaultTextureId: string;
  palette: Palette;
  // Factory that builds default elements for this style on a given format
  buildElements: (format: PostFormat) => AnyElement[];
  notes?: string; // what doesn't match yet
  keepsOwnLook?: boolean; // designed around its own colours (photo backgrounds, profile pictures): the profile look is not applied
  autoStack?: false;      // its centred texts stay loose (pinned over a picture, side by side…): a new post is not auto-stacked
}

export interface TexturePreset {
  id: string;
  name: string;
  category: 'paper' | 'grain' | 'pattern' | 'watermark';
  // Renders an SVG string sized w×h (in px) tinted with the given color
  build: (w: number, h: number, tint: string, intensity: number, scale: number, blend: string) => string;
  defaultIntensity: number;
  defaultScale: number;
  defaultTint: string;
  defaultBlend: string;
}

export const FORMAT_DIMENSIONS: Record<PostFormat, { w: number; h: number; label: string }> = {
  feed:   { w: 1080, h: 1350, label: 'Feed 4:5' },
  grid:   { w: 1080, h: 1440, label: 'Grid 3:4' },
  square: { w: 1080, h: 1080, label: 'Square 1:1' },
  story:  { w: 1080, h: 1920, label: 'Story 9:16' },
  reel:   { w: 1080, h: 1920, label: 'Reel 9:16' },
  avatar: { w: 1080, h: 1080, label: 'Profile picture' },
};
