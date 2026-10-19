# Brainstorm: the foundation of a big design library (2026-10-19)

Open brainstorm, nothing decided. This file keeps every direction on the table, wide on purpose.
Related: `psd-import/` (one way to feed the library). Clickable demo of options A–E: `library-options/index.html`.

## The question

Omar wants:
- a huge library of looks (ink, paper, minimalism, futurism, …)
- an AI that is smart about it
- elements that are fast to change
- one solid reference point that everything grows from
- a design that stays unified across a whole post or series once someone picks it

Today each element has many raw settings (colour, size, effects, …), and that's hard to manage at scale.

## 1. The solid point: what a "design" is made of (pick one, or combine)

| Option | What it means | Good | Hard |
|---|---|---|---|
| **A. Design DNA (tokens)** | A look is a short recipe, not a picture: paper, ink, accent, title font + body font, size scale, spacing, corner/line style, ornament set, texture, mood. Elements never store raw colours or sizes. They say "ink", "title size", "ornament-1". | Change the recipe once and the whole post or series changes. The AI only has to choose a recipe. Easy to keep unified. | Old posts store raw values and need migrating. Some designs need exceptions. |
| **B. Look × Layout × Content** | Three separate layers: the look (A), the layout skeleton (where things sit: "title top, quote centre, signature bottom"), and the words or photos. Any look can be mixed with any layout. | 30 looks × 40 layouts gives 1,200 combinations from 70 pieces. This is how Canva-style tools scale. | Some looks only work with some layouts, so we need compatibility tags. |
| **C. Element kits (smart components)** | Each family has its own ready parts: title block, quote card, frame, divider, badge, photo frame. Each part shows 3–5 simple knobs (size S/M/L, variant 1/2/3, colour role) instead of 40 raw settings. Advanced settings are hidden behind "more". | Fixes "too many settings". Fast to change. Hard for a user to break the design. | We have to design the kits one by one. |
| **D. Design rules (grammar)** | Write the design principles as code: contrast minimums, margins, max 2 fonts, hierarchy ratios, Arabic line height. Looks are then generated within those rules. | Infinite variety that stays good. Our QA already does part of this. | Generated designs can feel generic without hand-made seeds. |
| **E. Reference collection (mood board)** | A tagged gallery of finished designs we love (ours or Omar's references). New designs are built "near" one of them. | Very human, great for taste. | Not code by itself. Needs A, B or C to become editable. |

A likely combination: **A + B + C as the base format**. Every source below converts into that one format, which gives us the single reference point. D keeps it good, and E feeds taste.

## 2. Where the library's content can come from

- Hand-made by us: the ~35 styles in `editor/src/lib/styles/presets.ts`, rewritten as DNA recipes.
- **PSD import** (prototype done, see `psd-import/`): free templates → layout + kit parts + colours.
- SVG / Figma / Illustrator files: cleaner vectors than PSD, and Figma community files are free to study.
- **Design Scout AI**: looks at a reference picture and writes a new DNA recipe and layout inspired by it, never a copy.
- **Procedural generators:** code that draws Islamic geometric patterns (girih, stars), arabesque borders, frames, paper and ink textures. Endless, original, and ours.
- Open-licence sources: public-domain manuscripts and calligraphy scans (museum archives), open SVG ornament sets, open fonts. We tag the licence on every asset.
- **Omar's own likes:** every post he rates 👍 becomes a seed for new variations (the taste file already exists).
- A future community or other designers submitting families (marketplace idea).

## 3. Making the AI smart with it

- Every look and layout carries tags: mood (calm, bold, festive), occasion (Ramadan, Jumu'a, quote, bayt, announcement), text length, format, colour temperature, era (classic, modern, futurist).
- The AI picks by matching tags to the text and the request. It can also use "similarity" search (embeddings) on looks.
- A critic pass: QA plus taste scoring picks the best of 3 candidates.
- Learning loop: likes and dislikes adjust which looks the AI reaches for first.
- "Brief" stays tiny: the AI sees family names + tags, not every setting (fast).

## 4. Making change fast for the user

- Swap a whole family in one click (the recipe changes, the layout and words stay).
- Lock a family across a series or carousel: one theme for every slide.
- Brand kit: the @qab.asa logo, signature, colours and fonts applied to any family.
- Variants on every part ("show me 3 other dividers").
- Thumbnails pre-rendered so the gallery opens instantly.
- Settings panel cleanup: a switch opens its own settings right under it (tashkeel first: sent to the UI session), and rare settings sit behind "more".

## 5. Protecting our work

- Keep the recipes and kits on our side, not in the public web build. The web build only gets what it needs to render.
- A watermark or signature on exports from the free web edition.
- Licence tag on every imported asset. Imported third-party templates are for learning and inspiration; we don't redistribute them.
- Generated and procedural assets are fully ours.

## 6. Families to start with (examples, open list)

Ink & brush · Old paper / manuscript · Minimal · Futurism / neon · Geometric Islamic · Andalusian · Ottoman ·
Kufi grid · Soft pastel · Dark luxury (gold on black) · Newspaper / editorial · Brutalist · Watercolour · Night sky ·
Desert / sand · Botanical · Photo-led · Typographic only

## Open questions

- Which base (A, B, C, D, E, or a mix)?
- Rebuild the current presets as recipes first, or start new?
- How many families for a first version (5? 10?)
- Is the library only for Omar, or also for web-edition users?
