"""Qabas logo drafts in Omar's main font, OYMandisa: قبس wordmark (plain and swash) and the ق icon.
Usage: build_logo_mandisa.py <mandisa.ttf> <mandisa-swash.ttf> <outdir>"""
import sys, pathlib
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

PLAIN, SWASH, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
MINT, PAPER, INK = "#04EFAF", "#F4EEE2", "#1C1A17"

def shaped(path, text):
    """Shape text with HarfBuzz; return glyph set, placed glyphs and their ink bounds."""
    data = path.read_bytes(); tt = TTFont(path); gs = tt.getGlyphSet()
    b = hb.Buffer(); b.add_str(text); b.guess_segment_properties(); hb.shape(hb.Font(hb.Face(data)), b, {})
    x = 0; parts = []
    for info, pos in zip(b.glyph_infos, b.glyph_positions):
        parts.append((tt.getGlyphName(info.codepoint), x + pos.x_offset, pos.y_offset)); x += pos.x_advance
    bp = BoundsPen(gs)
    for n, dx, dy in parts: gs[n].draw(TransformPen(bp, (1, 0, 0, 1, dx, dy)))
    return gs, parts, bp.bounds

def fit(path, text, box):
    """SVG path of text, its ink box fitted and centred in box=(left, top, right, bottom)."""
    gs, parts, (x0, y0, x1, y1) = shaped(path, text)
    L, T, R, B = box
    s = min((R - L) / (x1 - x0), (B - T) / (y1 - y0))
    ox = L + ((R - L) - (x1 - x0) * s) / 2 - x0 * s
    oy = T + ((B - T) - (y1 - y0) * s) / 2 + y1 * s
    out = []
    for n, dx, dy in parts:
        p = SVGPathPen(gs); gs[n].draw(TransformPen(p, (s, 0, 0, -s, ox + dx * s, oy - dy * s))); out.append(p.getCommands())
    return " ".join(out)

def svg(w, h, body, bg, rx=0):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'<rect width="{w}" height="{h}" rx="{rx}" fill="{bg}"/><path d="{body}" fill="{MINT}"/>\n</svg>\n')

OUT.mkdir(parents=True, exist_ok=True)
plain = fit(PLAIN, "قبس", (100, 70, 900, 490))
swash = fit(SWASH, "قبس", (80, 90, 920, 470))
qaf = fit(PLAIN, "ق", (126, 96, 386, 416))
files = {
    "mandisa-A-wordmark-paper.svg": svg(1000, 560, plain, PAPER),
    "mandisa-B-wordmark-dark.svg": svg(1000, 560, plain, INK),
    "mandisa-C-swash-paper.svg": svg(1000, 560, swash, PAPER),
    "mandisa-D-swash-dark.svg": svg(1000, 560, swash, INK),
    "mandisa-E-icon-qaf-dark.svg": svg(512, 512, qaf, INK, 112),
    "mandisa-F-icon-qaf-paper.svg": svg(512, 512, qaf, PAPER, 112),
    # E full-bleed square: phones apply their own icon mask.
    "mandisa-E-icon-qaf-dark-square.svg": svg(512, 512, qaf, INK, 0),
}
for name, text in files.items(): (OUT / name).write_text(text)
print("ok", sorted(files))
