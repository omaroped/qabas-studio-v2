// What an outside AI agent (Claude Code, Gemini CLI, Antigravity… via MCP or HTTP) can do in the studio.
// Every action runs on the LIVE editor, exactly like clicking, so you see it happen and can undo it.
// Before designing, read `taste` and follow it. When Omar says he likes/dislikes something, record it (rate_post / hide_font / add_rule).
// Elements can be targeted by "id", or by "type" (+ optional "index", default 0), e.g. { "type": "verse" }.

export const AGENT_ACTIONS: Record<string, string> = {
  taste: "Omar's taste memory: fonts he hid, his rules, and what his 👍/👎 so far say (styles, presets, fonts, notes). Read it and follow it.",
  hide_font: '{ family } — Omar does not like this font: hide it everywhere (picker, presets, agents) and replace it in every post with his top favorite.',
  favorite_font: '{ family } — star a font: it goes to the very top of the font list (use favorites first when choosing fonts).',
  unfavorite_font: '{ family } — remove a font from the favorites.',
  show_font: '{ family } — undo hide_font.',
  add_rule: '{ rule } — save a lasting preference in Omar\'s words, e.g. "never use Kufi fonts for a bayt".',
  remove_rule: '{ index }',
  rate_post: '{ rating: like | dislike, note? } — record Omar\'s opinion of the open post (saved with its style, look and fonts).',
  state: 'Current post: format, style, look, palette, texture, every element (id, type, text, font, size, colour, position) and QA issues. Also the list of posts.',
  catalog: 'Everything you can choose from: styles, profile presets, textures, fonts (from the font folder), formats, element types, text markers.',
  new_post: '{ style?, format? } — create a post (format: feed | grid | square | story | reel | avatar).',
  select_post: '{ id } — open another post.',
  set_format: '{ format }',
  apply_style: '{ style } — switch the layout style (id from catalog.styles). The profile look stays on.',
  set_profile_preset: '{ preset } — profile-wide look for every post that follows the profile (id from catalog.presets, or null for style colours).',
  set_post_look: '{ mode } — this post only: "profile", a preset id, or "style".',
  set_texture: '{ texture?, intensity? (0-1), scale? (0.25-4), tint? (#hex), blend? }',
  set_palette: '{ paper?, ink?, accent?, muted?, panel?, highlight? } — #hex. Text drawn in a palette colour follows.',
  update_element: '{ id | type+index, ...changes } — text, fontFamily, fontSize, fontSizeAuto, fontWeight, lineHeight, letterSpacing, textAlign, color, x, y, width, height (percent of canvas, x/y = centre), rotation, opacity, baytLayout (stacked | side-by-side), hideTashkeel, highlightColor, highlightHeight, highlightLift, boxed, boxBg, boxColor, hidden, locked.',
  set_text: '{ id | type+index, text } — markers: ==highlight== *accent* **bold** [[tag]] {muted|colour}. A bayt: sadr and ajuz on separate lines.',
  mark_text: '{ id | type+index, find, mark, color? } — style the first occurrence of "find": mark = bold | accent | highlight | tag | color | plain.',
  add_element: '{ type, ...props } — verse, headline, paragraph, label, logo, footer, counter, rule, dots, seal, image.',
  remove_element: '{ id | type+index }',
  select_element: '{ id | type+index } — or null to deselect.',
  set_tashkeel: '{ hide, id? | type? } — show or hide tashkeel (on one element, or on every text of the post).',
  undo: 'Undo the last change.',
  redo: 'Redo.',
  qa: 'Run the quality check now and return the issues (errors block export).',
  export: '{ scale? } — export PNG to data/exports (scale 1 = 1080px, 2 = 2160px). Blocked while QA finds errors.',
  list_quotes: '{ scholar?, category?, search? } — list scholar quotes from the library (50 Tarefe quotes, Dr. Nayef quotes).',
  use_quote: '{ id, scholar? } — fill the open post with quote #id (applies Scholar Portrait layout if not a scholar post, auto-highlights punchline, sets scholar info).',
  batch: '{ commands: [{ action, args }, ...] } — run several actions in one go.',
};
