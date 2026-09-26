import { Post } from '../editor/types';
import { styleById } from './presets';
import { textureById } from './textures';
import { ProfilePreset } from './profilePresets';
import { recolorElements, presetFontFor } from './recolor';

/** Give a post a profile preset's look (palette + fonts + texture), or back to its style's own colours (preset = null). */
export function withLook(post: Post, preset: ProfilePreset | null, availableFonts: Set<string> | null): Post {
  const style = styleById(post.styleId);
  const target = preset ? preset.palette : style.palette;
  let elements = recolorElements(post.elements, post.palette, target);
  if (preset) {
    elements = elements.map((el) => {
      const f = presetFontFor(el, preset.fonts);
      if (!f || !('fontFamily' in el) || (availableFonts && availableFonts.size && !availableFonts.has(f))) return el;
      return { ...el, fontFamily: f };
    });
  }
  const tex = textureById(preset ? preset.textureId : style.defaultTextureId);
  const textureConfig = preset ? { ...preset.texture } : { tint: tex.defaultTint, intensity: tex.defaultIntensity, scale: tex.defaultScale, blend: tex.defaultBlend };
  return { ...post, palette: { ...target }, elements, textureId: tex.id, textureConfig, presetId: preset?.id ?? null };
}
