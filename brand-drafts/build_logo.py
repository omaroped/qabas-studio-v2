"""Build the Qabas logo set from the liked post: Reem Kufi 500 قبس in #04efaf with the framed figure."""
import io, sys, pathlib
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

FONT, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
MINT, PAPER, INK, RED = "#04EFAF", "#F4EEE2", "#1C1A17", "#8E1B1B"

tt = TTFont(FONT)
if "fvar" in tt: tt = instantiateVariableFont(tt, {"wght": 500})
buf = io.BytesIO(); tt.save(buf); data = buf.getvalue()
tt = TTFont(io.BytesIO(data)); gs = tt.getGlyphSet()
font = hb.Font(hb.Face(data))
b = hb.Buffer(); b.add_str("قبس"); b.guess_segment_properties(); hb.shape(font, b, {})

def word_paths():
    x = 0; parts = []
    for info, pos in zip(b.glyph_infos, b.glyph_positions):
        name = tt.getGlyphName(info.codepoint)
        parts.append((name, x + pos.x_offset, pos.y_offset)); x += pos.x_advance
    bp = BoundsPen(gs)
    for n, dx, dy in parts: gs[n].draw(TransformPen(bp, (1, 0, 0, 1, dx, dy)))
    return parts, bp.bounds

parts, (x0, y0, x1, y1) = word_paths()

def word_svg(box):
    """Fit the word's ink box into box=(left, top, right, bottom); y flipped for SVG."""
    L, T, R, B = box
    s = min((R - L) / (x1 - x0), (B - T) / (y1 - y0))
    ox = L + ((R - L) - (x1 - x0) * s) / 2 - x0 * s
    oy = T + ((B - T) - (y1 - y0) * s) / 2 + y1 * s
    out = []
    for n, dx, dy in parts:
        p = SVGPathPen(gs)
        gs[n].draw(TransformPen(p, (s, 0, 0, -s, ox + dx * s, oy - dy * s)))
        out.append(p.getCommands())
    return " ".join(out)

# Word ink box as measured on the liked 1080 export.
WORD = word_svg((85, 235, 970, 710))

def figure(uid, frame=MINT, top="#000000", circle="#FFFFFF", dx=0):
    """The framed figure, drawn in the export's 1080 coordinates."""
    return f'''<g transform="translate({dx} 0)">
  <defs>
    <linearGradient id="fill{uid}" x1="0" y1="420" x2="0" y2="640" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="{top}"/><stop offset="0.42" stop-color="{top}"/>
      <stop offset="1" stop-color="#C9C6C2"/></linearGradient>
    <linearGradient id="edge{uid}" x1="0" y1="420" x2="0" y2="640" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="{frame}"/><stop offset="0.6" stop-color="{frame}"/>
      <stop offset="1" stop-color="#C8FBEA"/></linearGradient>
  </defs>
  <circle cx="216" cy="467" r="82" fill="{circle}"/>
  <rect x="146" y="425" width="138" height="215" fill="url(#fill{uid})" stroke="url(#edge{uid})" stroke-width="10"/>
  <path d="M251 557 H284 V640 H251 Z" fill="url(#edge{uid})"/>
  <g fill="none" stroke="url(#edge{uid})" stroke-linecap="round">
    <path d="M152 428 Q215 466 280 428" stroke-width="8"/>
    <path d="M152 428 Q206 520 209 604 Q209 622 203 640" stroke-width="8"/>
    <path d="M209 604 Q222 572 251 557" stroke-width="8"/>
    <path d="M222 500 Q242 528 262 500" stroke-width="5.5"/>
  </g></g>'''

def svg(w, h, vb, body, bg=None, rx=0):
    rect = f'<rect x="{vb[0]}" y="{vb[1]}" width="{vb[2]}" height="{vb[3]}" rx="{rx}" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
            f'viewBox="{" ".join(map(str, vb))}">{rect}{body}\n</svg>\n')

OUT.mkdir(parents=True, exist_ok=True)
# A — full wordmark on paper, as in the post.
a = figure("a", dx=-6) + f'\n  <path d="{WORD}" fill="{MINT}"/>\n  <path d="M540 467 L548 475 L540 483 L532 475 Z" fill="{RED}"/>'
(OUT / "qabas-logo-A-wordmark.svg").write_text(svg(1000, 560, (40, 200, 970, 545), a, PAPER, 0))
# B — dark version: night paper, white circle becomes a soft mint glow.
bdy = figure("b", circle="#2A2723", dx=-6) + f'\n  <path d="{WORD}" fill="{MINT}"/>\n  <path d="M540 467 L548 475 L540 483 L532 475 Z" fill="{RED}"/>'
(OUT / "qabas-logo-B-dark.svg").write_text(svg(1000, 560, (40, 200, 970, 545), bdy, INK, 0))
# C — app icon: the figure alone, centred in a rounded paper tile.
c = figure("c")
(OUT / "qabas-logo-C-icon.svg").write_text(svg(512, 512, (85, 380, 262, 262), c, PAPER, 52))
# D — app icon dark tile.
d = figure("d", circle="#2A2723")
(OUT / "qabas-logo-D-icon-dark.svg").write_text(svg(512, 512, (85, 380, 262, 262), d, INK, 52))
# E / F — small-size icon: the qaf alone with its diamond dots, readable at 16 px.
qb = hb.Buffer(); qb.add_str("ق"); qb.guess_segment_properties(); hb.shape(font, qb, {})
qn = tt.getGlyphName(qb.glyph_infos[0].codepoint); qp = BoundsPen(gs); gs[qn].draw(qp)
qx0, qy0, qx1, qy1 = qp.bounds; qs = 340 / max(qx1 - qx0, qy1 - qy0)
qpen = SVGPathPen(gs)
gs[qn].draw(TransformPen(qpen, (qs, 0, 0, -qs, 256 - (qx0 + qx1) / 2 * qs, 256 + (qy0 + qy1) / 2 * qs)))
Q = qpen.getCommands()
(OUT / "qabas-logo-E-icon-qaf-dark.svg").write_text(svg(512, 512, (0, 0, 512, 512), f'<path d="{Q}" fill="{MINT}"/>', INK, 112))
(OUT / "qabas-logo-F-icon-qaf-paper.svg").write_text(svg(512, 512, (0, 0, 512, 512), f'<path d="{Q}" fill="{MINT}"/><path d="M256 452 l10 10 -10 10 -10 -10z" fill="{RED}"/>', PAPER, 112))
# E full-bleed square (no rounded corners): phones apply their own icon mask.
(OUT / "qabas-logo-E-icon-qaf-dark-square.svg").write_text(svg(512, 512, (0, 0, 512, 512), f'<path d="{Q}" fill="{MINT}"/>', INK, 0))
print("ok", [p.name for p in OUT.glob("qabas-logo-*.svg")])
