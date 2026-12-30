#!/usr/bin/env python3
"""Draws the layout mockups of PLAN.md. All pictures and sound shown are invented, no recording is used.

    pip install numpy pillow cairosvg
    python3 draw_mockups.py            # writes the JPEG files next to this script
"""
import base64, html, io, math, pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import cairosvg

OUT = pathlib.Path(__file__).parent
FONT = "Inter, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
INK, MUTE, LINE, BG, PANEL, BLUE = "#20252b", "#5b6773", "#d5dbe1", "#f1f4f7", "#ffffff", "#2f6ea5"
RIG = {"A": "#e07a2f", "B": "#2a8f83", "Old": "#7a5bc0", "New": "#8a94a0"}
STAGE = "#0f1822"
MAPS = {
    "inferno": ["000004", "1f0c48", "550f6d", "88226a", "ba3655", "e35933", "f98e09", "f9cb35", "fcffa4"],
    "viridis": ["440154", "482878", "3e4989", "31688e", "26828e", "1f9e89", "35b779", "6ece58", "b5de2b", "fde725"],
}


# ------------------------------------------------------------------ invented pictures and sound
def png(img):
    b = io.BytesIO(); img.save(b, "PNG")
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()


DOLPHIN = [(1.0, .03), (.9, -.02), (.82, -.09), (.6, -.14), (.35, -.17), (.16, -.175), (.06, -.26), (-.06, -.32), (-.04, -.22), (-.08, -.15),
           (-.4, -.09), (-.72, -.03), (-.86, -.07), (-1.0, -.15), (-.93, 0), (-.99, .12), (-.84, .06), (-.72, .025), (-.3, .09), (.05, .13),
           (.2, .13), (.1, .24), (.1, .33), (.25, .24), (.38, .13), (.6, .11), (.82, .08), (.92, .055)]


def smooth(pts, n=6):
    out = []
    for i in range(len(pts)):
        p0, p1, p2, p3 = (np.array(pts[(i + k) % len(pts)], float) for k in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    return out


def scene(w, h, seed, tint, animals, flip=False):
    """A plain underwater scene with grey silhouettes."""
    r = np.random.default_rng(seed)
    y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None, :]
    light = np.exp(-((x - r.uniform(.3, .7)) ** 2 / .18 + y ** 2 / .55))
    rgb = np.stack([np.broadcast_to(c * (1 - .62 * y) + 70 * light, (h, w)) for c in tint], -1)
    noise = np.asarray(Image.fromarray((r.random((h // 24 + 2, w // 24 + 2)) * 255).astype("uint8")).resize((w, h), Image.BICUBIC), float) - 128
    rgb = np.clip(rgb + noise[..., None] * .07, 0, 255).astype("uint8")
    img = Image.fromarray(rgb)
    d = ImageDraw.Draw(img)
    floor = [(0, h)] + [(i, h * (.9 + .02 * math.sin(i / 37 + seed))) for i in range(0, w + 8, 8)] + [(w, h)]
    d.polygon(floor, fill=tuple(int(c * .42) for c in tint))
    for cx, cy, size, angle, shade in animals:
        layer = Image.new("RGBA", (w, h)); ld = ImageDraw.Draw(layer)
        a = math.radians(angle); s = size * w
        def place(p, dy=0):
            X, Y = p[0] * s * (-1 if flip else 1), (p[1] + dy) * s
            return cx * w + X * math.cos(a) - Y * math.sin(a), cy * h + X * math.sin(a) + Y * math.cos(a)
        body = smooth(DOLPHIN)
        ld.polygon([place(p) for p in body], fill=(shade, shade + 10, shade + 18, 255))
        belly = [(p[0] * .8 + .05, p[1] * .55 + .045) for p in body if p[1] > -.02 and -.6 < p[0] < .85]
        ld.polygon([place(p) for p in belly], fill=(shade + 34, shade + 44, shade + 50, 150))
        img.paste(layer.filter(ImageFilter.GaussianBlur(max(.8, w / 900))), (0, 0), layer.filter(ImageFilter.GaussianBlur(max(.8, w / 900))))
    return img


def colour(v, name):
    stops = np.array([[int(s[i:i + 2], 16) for i in (0, 2, 4)] for s in MAPS[name]], float)
    p = np.clip(v, 0, 1) * (len(stops) - 1); i = np.minimum(p.astype(int), len(stops) - 2); f = (p - i)[..., None]
    return (stops[i] * (1 - f) + stops[i + 1] * f).astype("uint8")


EVENTS = np.random.default_rng(5)
CLICKS = np.sort(np.concatenate([s + np.cumsum(EVENTS.uniform(.006, .016, n)) for s, n in ((.08, 9), (.31, 14), (.56, 11), (.83, 12))]))


def spectrogram(w, h, seed, name="inferno", top=1.0, shift=0.0, gap=None):
    """Clicks (upright lines) and two whistles (curves). `top` = how far up the clicks reach."""
    r = np.random.default_rng(seed)
    v = .13 + .05 * r.random((h, w)) + .16 * np.exp(-np.linspace(0, 9, h))[::-1][:, None]
    fy = np.linspace(1, 0, h)[:, None]
    for c in CLICKS + shift:
        px = c * w
        shape = np.exp(-((np.arange(w) - px) / 1.1) ** 2)[None, :]
        v += shape * np.clip(1.1 - np.abs(fy - .45 * top) / (.5 * top), 0, 1) * r.uniform(.4, .85)
    for x0, x1, f0, amp in ((.16, .29, .10, .035), (.66, .80, .13, .03)):
        xs = np.arange(int((x0 + shift) * w), int((x1 + shift) * w)); t = np.linspace(0, 1, len(xs))
        for k in (1, 2):
            f = k * (f0 + amp * np.sin(t * 7)) * (.96 / max(.4, 1))
            v[:, xs] += np.exp(-((fy - f) / .016) ** 2) * (.75 if k == 1 else .32)
    img = colour(v, name)
    if gap: img[:, int(gap[0] * w):int(gap[1] * w)] = (24, 32, 42)
    return Image.fromarray(img)


# ------------------------------------------------------------------ drawing helpers
class Page:
    def __init__(self, w, h, bg=BG):
        self.w, self.h, self.s, self.n = w, h, [], 0
        self.rect(0, 0, w, h, bg)

    def add(self, s): self.s.append(s)

    def rect(self, x, y, w, h, fill="none", stroke=None, r=0, sw=1, dash=None, o=1, fo=1):
        self.add(f'<rect x="{x}" y="{y}" width="{max(0, w)}" height="{max(0, h)}" rx="{r}" fill="{fill}" opacity="{o}" fill-opacity="{fo}"' +
                 (f' stroke="{stroke}" stroke-width="{sw}"' if stroke else "") + (f' stroke-dasharray="{dash}"' if dash else "") + "/>")

    def text(self, x, y, t, size=12, fill=INK, weight=400, anchor="start", mono=False):
        fam = "'DejaVu Sans Mono', monospace" if mono else FONT
        self.add(f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}" font-family="{fam}">{html.escape(t)}</text>')

    def line(self, x1, y1, x2, y2, c=LINE, w=1, dash=None):
        self.add(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{c}" stroke-width="{w}"' + (f' stroke-dasharray="{dash}"' if dash else "") + "/>")

    def poly(self, pts, fill="none", stroke=None, w=1, o=1, close=True):
        self.add(f'<{"polygon" if close else "polyline"} points="{" ".join(f"{a:.1f},{b:.1f}" for a, b in pts)}" fill="{fill}" opacity="{o}"' +
                 (f' stroke="{stroke}" stroke-width="{w}"' if stroke else "") + "/>")

    def circle(self, x, y, r, fill="none", stroke=None, w=1, o=1):
        self.add(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" opacity="{o}"' + (f' stroke="{stroke}" stroke-width="{w}"' if stroke else "") + "/>")

    def image(self, x, y, w, h, img): self.add(f'<image x="{x}" y="{y}" width="{w}" height="{h}" preserveAspectRatio="none" href="{png(img)}"/>')

    def button(self, x, y, t, w=None, on=False, h=24, size=12, ghost=False):
        menu = t.endswith(" ▾"); t = t[:-2] if menu else t
        w = w or 16 + len(t) * size * .57
        self.rect(x, y, w, h, BLUE if on else ("none" if ghost else "#fff"), None if ghost else ("#245887" if on else "#b8c2cc"), 4)
        self.text(x + w / 2 - (5 if menu else 0), y + h / 2 + size * .36, t, size, "#fff" if on else INK, 500 if on else 400, "middle")
        if menu: self.down(x + w - 15, y + h / 2 - 2)
        return x + w + 6

    def badge(self, x, y, t, fill, ink="#fff", size=10.5, right=False):
        w = 10 + len(t) * size * .56
        if right: x -= w
        self.rect(x, y, w, size + 6, fill, None, 3); self.text(x + w / 2, y + size + 1.4, t, size, ink, 500, "middle")
        return x + w + 5

    def down(self, x, y, c=MUTE): self.poly([(x, y), (x + 8, y), (x + 4, y + 5)], c)
    def right(self, x, y, c=MUTE): self.poly([(x, y), (x, y + 8), (x + 5, y + 4)], c)

    def check(self, x, y, on=True):
        self.rect(x, y, 11, 11, BLUE if on else "#fff", "#245887" if on else "#8d99a5", 2)
        if on: self.poly([(x + 2.4, y + 5.6), (x + 4.7, y + 8), (x + 8.8, y + 3)], "none", "#fff", 1.6, close=False)

    def radio(self, x, y, on, c):
        self.circle(x + 5.5, y + 5.5, 5, "#fff", c if on else "#8d99a5", 1.2)
        if on: self.circle(x + 5.5, y + 5.5, 2.7, c)

    def enlarge(self, x, y):
        for a, b, i, j in ((0, 0, 1, 1), (10, 0, -1, 1), (0, 9, 1, -1), (10, 9, -1, -1)):
            self.poly([(x + a, y + b + 3 * j), (x + a, y + b), (x + a + 3 * i, y + b)], "none", MUTE, 1.3, close=False)

    def on_picture(self, x, y, c): self.rect(x, y, 11, 8, "none", c, 1.5, 1.4)
    def on_sound(self, x, y, c):
        for i, k in enumerate((3, 8, 5, 9, 4)): self.line(x + i * 2.6, y + 4 - k / 2, x + i * 2.6, y + 4 + k / 2, c, 1.4)

    def play(self, x, y, s=1, c="#fff"): self.poly([(x, y), (x, y + 12 * s), (x + 10 * s, y + 6 * s)], c)
    def pause(self, x, y, c="#fff"): self.rect(x, y, 4, 12, c); self.rect(x + 7, y, 4, 12, c)

    def save(self, name, scale=1.5):
        tag = f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}">'
        data = cairosvg.svg2png(bytestring=(tag + "".join(self.s) + "</svg>").encode(), scale=scale)
        img = Image.open(io.BytesIO(data)).convert("RGB")
        img.save(OUT / name, quality=88, subsampling=0, optimize=True); print(name, img.size, (OUT / name).stat().st_size // 1024, "KB")


def label(p):
    """Every picture says that it is a drawing."""
    p.rect(p.w - 330, p.h - 22, 330, 22, "#fff3cd"); p.text(p.w - 10, p.h - 7, "MOCKUP: drawn, not a screenshot. Data is invented.", 11.5, "#7a5a00", 600, "end")


def topbar(p, view="Grid", panel=None):
    p.rect(0, 0, p.w, 44, PANEL); p.line(0, 44, p.w, 44)
    p.text(14, 28, "16 Dec 2026, three rigs", 14, INK, 600)
    x = 212
    x = p.button(x, 10, "Open folder…"); x = p.button(x, 10, "Add files…"); x += 14
    for v in ("Grid", "Focus", "Sound"): x = p.button(x, 10, v, 58, on=v == view) - 2
    x += 16
    x = p.button(x, 10, "Undo"); x = p.button(x, 10, "Redo")
    x = p.w - 474 + 24
    for v in ("Mark", "Table", "Tags", "Display", "Sync"): x = p.button(x, 10, v, 58, on=v == panel) - 2
    x += 10
    x = p.button(x, 10, "Export", 60); p.button(x, 10, "?", 26)


DOTS = ["#ff5a4d", "#ffb03a", "#57e08a", "#4fc3ff", "#d58cff"]


def video(p, x, y, w, rig, name, file, seed, tint, animals, err="+3 ms", sound=False, dots=(), flip=False, warn=None, h=None, original=False, frame="f 1534"):
    h = h or round(w * 9 / 16)
    p.rect(x, y, w, 22, "#fff", LINE); p.rect(x, y, 4, 22, RIG[rig])
    p.text(x + 12, y + 15, name, 12, INK, 650); p.text(x + 18 + len(name) * 7.2, y + 15, file, 11, MUTE)
    bx = x + w - 6
    p.enlarge(bx - 11, y + 6.5); bx -= 20
    if sound: p.badge(bx, y + 3, "SOUND", RIG[rig], right=True); bx -= 50
    if warn: p.badge(bx, y + 3, warn, "#b45309", right=True)
    p.image(x, y + 22, w, h, scene(int(w * 1.5), int(h * 1.5), seed, tint, animals, flip))
    for i, (dx, dy, rr, c, o) in enumerate(dots):
        p.circle(x + dx * w, y + 22 + dy * h, rr, DOTS[c], "#fff", .8, o)
    p.rect(x + 6, y + h + 2, 150 if original else 116, 15, "#000", None, 3, o=.55)
    p.text(x + 11, y + h + 13, f"{frame}  {err}" + ("  original" if original else ""), 10, "#fff", 500)
    return h + 22


SCENES = {
    "A": dict(seed=3, tint=(28, 104, 142), animals=[(.36, .5, .2, 8, 74), (.7, .34, .13, -12, 62)]),
    "B": dict(seed=9, tint=(24, 112, 130), animals=[(.62, .55, .24, -6, 78), (.22, .33, .1, 14, 60)], flip=True),
    "Old": dict(seed=14, tint=(48, 96, 104), animals=[(.5, .46, .15, 4, 70), (.78, .62, .11, -20, 60)]),
}


def transport(p, x, y, w, playing=True, clock="0:01:04.771", speed="1×", rate="Sound: A, channel 5"):
    p.rect(x, y, w, 38, PANEL, LINE)
    p.button(x + 8, y + 7, "|◀", 30); p.button(x + 42, y + 7, "◀", 28)
    p.rect(x + 74, y + 7, 46, 24, BLUE, "#245887", 4)
    p.pause(x + 91, y + 13) if playing else p.play(x + 93, y + 13)
    p.button(x + 124, y + 7, "▶", 28); p.button(x + 156, y + 7, "▶|", 30)
    p.text(x + 204, y + 24, clock, 16, INK, 600, mono=True); p.text(x + 326, y + 24, "/ 0:30:41", 12, MUTE)
    p.button(x + 402, y + 7, f"Speed {speed} ▾", 92); p.button(x + 500, y + 7, rate + " ▾", 152)
    if w > 800:
        p.text(x + 668, y + 24, "Volume", 12, MUTE); p.line(x + 716, y + 19, x + 796, y + 19, "#b8c2cc", 3); p.circle(x + 762, y + 19, 6, "#fff", BLUE, 2)
    if w > 1100:
        p.text(x + 822, y + 24, "Step", 12, MUTE); p.button(x + 852, y + 7, "1 frame of A ▾", 110)
        p.badge(x + w - 12, y + 11, "all within 1 frame", "#d9f0e0", "#1c6b39", right=True)


def overview(p, x, y, w, rigs=("A", "B", "Old"), cursor=.035, marks=True):
    """The whole session: one lane per rig, what was recorded, where the marks are, and the visible window."""
    h = 16 * len(rigs) + 12
    p.rect(x, y, w, h, PANEL, LINE); gx, gw = x + 40, w - 52
    spans = {"A": [(0, .405), (.405, .81), (.81, 1)], "B": [(.0, .405), (.405, .81), (.81, .99)],
             "Old": [(0, .194), (.1955, .389), (.3905, .584), (.5855, .779), (.7805, .95)], "New": [(0, .5)]}
    r = np.random.default_rng(2)
    for i, g in enumerate(rigs):
        ly = y + 7 + i * 16
        p.text(x + 8, ly + 10, g, 11, RIG[g], 650)
        for a, b in spans[g]: p.rect(gx + a * gw, ly, (b - a) * gw - 1, 11, RIG[g], None, 2, o=.25)
        if marks:
            for c in r.normal(.3, .05, 40).tolist() + r.uniform(.02, .94, 50).tolist():
                if 0 < c < .95: p.line(gx + c * gw, ly + 2, gx + c * gw, ly + 9, RIG[g], 1)
    p.rect(gx + cursor * gw - 7, y + 3, 14, h - 6, "none", INK, 2, 1.4)
    p.line(gx + cursor * gw, y + 1, gx + cursor * gw, y + h - 1, "#c62828", 1.5)
    return h


def ruler(p, x, y, w, t0=62, span=6, gutter=84):
    p.rect(x, y, w, 18, "#e9edf1"); gx, gw = x + gutter, w - gutter
    for i in range(span * 2 + 1):
        px = gx + gw * i / (span * 2); p.line(px, y + (8 if i % 2 else 3), px, y + 18, "#8d99a5")
        if i % 2 == 0 and i < span * 2: p.text(px + 4, y + 13, f"{(t0 + i // 2) // 60}:{(t0 + i // 2) % 60:02d}", 10.5, MUTE)


def track(p, x, y, w, rig, name, sub, seed, wave_h=34, spec_h=72, top="96 kHz", cursor=.46, shift=0.0, gutter=84, cmap="inferno", reach=1.0, marks=True, gap=None):
    gx, gw, h = x + gutter, w - gutter, wave_h + spec_h
    p.rect(x, y, gutter, h, PANEL, LINE); p.rect(x, y, 4, h, RIG[rig])
    p.text(x + 12, y + 16, name, 12, INK, 650); p.text(x + 12, y + 30, sub, 10, MUTE); p.down(x + gutter - 13, y + 24)
    p.text(x + gutter - 4, y + wave_h + 10, top, 9, MUTE, 400, "end"); p.text(x + gutter - 4, y + h - 3, "0", 9, MUTE, 400, "end")
    p.rect(gx, y, gw, wave_h, "#16222e")
    r = np.random.default_rng(seed + 50); n = int(gw // 2); amp = .06 + .05 * r.random(n)
    for c in CLICKS + shift:
        i = int(c * n)
        if 0 <= i < n: amp[i:i + 2] = r.uniform(.45, .95)
    if gap: amp[int(gap[0] * n):int(gap[1] * n)] = 0
    mid = y + wave_h / 2; up = [(gx + i * 2, mid - a * wave_h * .47) for i, a in enumerate(amp)]
    p.poly(up + [(a, 2 * mid - b) for a, b in reversed(up)], RIG[rig], o=.95)
    p.image(gx, y + wave_h, gw, spec_h, spectrogram(int(gw * 1.4), int(spec_h * 1.6), seed, cmap, reach, shift, gap))
    if marks:
        for k, c in enumerate(CLICKS + shift):
            if gap and gap[0] < c < gap[1]: continue
            p.circle(gx + c * gw, y + wave_h + spec_h * (.24 + .1 * (k % 3)), 2.6, DOTS[k % 5], "#fff", .5)
    p.rect(gx, y, gw, h, "none", "#33414f")
    return h


def cursor_line(p, x, y1, y2): p.line(x, y1, x, y2, "#ff3b30", 1.6); p.poly([(x - 5, y1), (x + 5, y1), (x, y1 + 6)], "#ff3b30")


def sources(p, x, y, w, h, rows, extra=None):
    p.rect(x, y, w, h, PANEL, LINE); p.text(x + 12, y + 21, "Sources", 13, INK, 650); p.text(x + w - 10, y + 21, "« hide", 11, BLUE, 400, "end")
    cy = y + 34
    for rig, name, state, lines, sound, shown in rows:
        hh = 34 + 15 * len(lines)
        p.rect(x + 8, cy, w - 16, hh, "#f7f9fb", LINE, 5); p.rect(x + 8, cy, 4, hh, RIG[rig], None, 2)
        p.text(x + 20, cy + 18, name, 12.5, INK, 650)
        tone = {"ok": ("#d9f0e0", "#1c6b39"), "check": ("#ffe8bd", "#7a4b00"), "failed": ("#f8d7d7", "#8c1c1c"), "shifted": ("#ffe8bd", "#7a4b00"), "no picture": ("#ffe8bd", "#7a4b00")}[state]
        p.badge(x + w - 16, cy + 6, state, tone[0], tone[1], right=True)
        for i, l in enumerate(lines): p.text(x + 20, cy + 34 + i * 15, l, 10.5, MUTE)
        cy += hh + 24
        p.check(x + 14, cy - 18, shown); p.text(x + 30, cy - 9, "shown", 10.5, INK if shown else MUTE)
        p.radio(x + 82, cy - 18, sound, RIG[rig]); p.text(x + 98, cy - 9, "sound", 10.5, RIG[rig] if sound else MUTE, 600 if sound else 400)
        cy += 6
    if extra: extra(cy)


ROWS = [("A", "A", "ok", ["GoPro · 4 files · 59.94 fps", "Zoom F6 · 3 files · 192 kHz", "it is the clock"], True, True),
        ("B", "B", "ok", ["GoPro · 4 files · 59.94 fps", "Zoom F6 · 3 files · 192 kHz", "+0.346 s · −3.7 ppm"], False, True),
        ("Old", "Old device", "ok", ["6 videos · 20 fps", "6 recordings · 500 kHz", "each file on its own"], False, True)]


# ------------------------------------------------------------------ the pictures
def grid():
    p = Page(1440, 900); topbar(p); sources(p, 8, 52, 204, 840, ROWS, lambda y: files_box(p, y))
    x, w = 220, 1212; vw = 398
    dots = [(.46, .47, 5, 0, 1), (.49, .49, 4, 1, .8), (.44, .5, 4, 2, .55), (.76, .33, 4, 3, .9)]
    video(p, x, 52, vw, "A", "A", "GH01….MP4", sound=True, dots=dots, **SCENES["A"])
    video(p, x + vw + 9, 52, vw, "B", "B", "GH01….MP4", err="−4 ms", frame="f 1499", dots=[(.4, .56, 5, 0, 1), (.43, .53, 4, 1, .7), (.15, .32, 4, 3, .8)], **SCENES["B"])
    video(p, x + 2 * (vw + 9), 52, vw, "Old", "Old device", "20261214_15.33.43.mkv", err="+11 ms", frame="f 1286", dots=[(.6, .45, 5, 0, 1), (.57, .48, 4, 2, .6)], **SCENES["Old"])
    y = 52 + 22 + 224 + 8
    transport(p, x, y, w); y += 44; y += overview(p, x, y, w) + 6
    ruler(p, x, y, w); top = y; y += 18
    y += track(p, x, y, w, "A", "A", "ch 5", 1, 40, 104) + 4
    y += track(p, x, y, w, "B", "B", "ch 5", 2, 40, 104, shift=.0012) + 4
    y += track(p, x, y, w, "Old", "Old device", "ch 3", 3, 40, 104, top="250 kHz", shift=.0009, reach=.62) + 4
    cursor_line(p, x + 84 + (w - 84) * .46, top, y - 4); label(p); p.save("1_grid.jpg")


def files_box(p, y):
    p.text(20, y + 14, "Marks and detections", 12, INK, 650)
    for i, (t, on) in enumerate([("Impulse6_srpPhat, clicks", 1), ("Whistles", 1), ("My marks (38)", 1), ("raven_A.selections.txt", 0)]):
        p.check(20, y + 25 + 18 * i, on); p.text(37, y + 34 + 18 * i, t, 11, INK if on else MUTE)


def focus():
    p = Page(1440, 900); topbar(p, "Focus"); x, w = 8, 1424
    vw = 1010
    h = video(p, x, 52, vw, "B", "B", "GH01….MP4", err="−2 ms", frame="f 1499", h=505, original=True, dots=[(.4, .56, 9, 0, 1), (.43, .53, 7, 1, .7), (.37, .58, 6, 2, .45), (.15, .32, 7, 3, .8)], **SCENES["B"])
    sx, sw = x + vw + 8, w - vw - 8
    hh = video(p, sx, 52, sw, "A", "A", "GH01….MP4", sound=True, h=225, dots=[(.46, .47, 5, 0, 1), (.76, .33, 4, 3, .9)], **SCENES["A"])
    video(p, sx, 52 + hh + 8, sw, "Old", "Old device", "20261214_15.33.43.mkv", err="+9 ms", frame="f 1286", h=h - hh - 30, dots=[(.6, .45, 5, 0, 1)], **SCENES["Old"])
    y = 52 + h + 6
    transport(p, x, y, w); y += 44; y += overview(p, x, y, w) + 6; ruler(p, x, y, w); top = y; y += 18
    y += track(p, x, y, w, "B", "B", "ch 5", 2, 34, 84, shift=.0012) + 3
    for g, n in (("A", "A"), ("Old", "Old device")):
        p.rect(x, y, w, 20, PANEL, LINE); p.rect(x, y, 4, 20, RIG[g]); p.right(x + 12, y + 6); p.text(x + 24, y + 14, n, 11.5, INK, 600); p.text(x + 110, y + 14, "waveform and spectrogram hidden, click to show", 11, MUTE); y += 23
    cursor_line(p, x + 84 + (w - 84) * .46, top, y - 3); label(p); p.save("2_focus.jpg")


def field(p, x, y, w, name, value, dirty=False):
    p.text(x, y, name, 10.5, MUTE); p.rect(x, y + 5, w, 24, "#fffbea" if dirty else "#fff", "#c99a2e" if dirty else "#b8c2cc", 4); p.text(x + 8, y + 21, value, 12)


def annotate():
    p = Page(1440, 900); topbar(p, "Focus", "Mark"); x, w = 8, 1076
    # tools sit right above the picture they work on
    p.rect(x, 52, w, 36, PANEL, LINE); bx = x + 8
    for t in ("Select", "Point", "Box", "Circle", "Square", "Triangle"): bx = p.button(bx, 58, t, on=t == "Box") - 2
    p.line(bx + 6, 58, bx + 6, 82); bx += 14
    for t in ("Instant", "Time range", "Time + frequency"): bx = p.button(bx, 58, t) - 2
    p.line(bx + 6, 58, bx + 6, 82); bx += 16
    p.text(bx, 74, "Tag", 12, MUTE); p.rect(bx + 26, 58, 50, 24, "#fff", "#b8c2cc", 4); p.text(bx + 34, 74, "f", 12, INK, 600)
    p.text(bx + 88, 74, "Label", 12, MUTE); p.rect(bx + 122, 58, 150, 24, "#fff", "#b8c2cc", 4); p.text(bx + 130, 74, "optional note", 12, "#9aa5b0")
    vw = 800
    h = video(p, x, 94, vw, "B", "B", "GH01….MP4", err="paused, exact", frame="f 1499", original=False, h=420, **SCENES["B"])
    # box with handles around the animal
    X, Y = x + vw * .365, 94 + 22 + 420 * .36; W, H = vw * .5, 420 * .37
    p.rect(X, Y, W, H, "#ffd54a", "#ffd54a", 0, 2, fo=.13)
    for a in (0, .5, 1):
        for b in (0, .5, 1):
            if (a, b) != (.5, .5): p.rect(X + a * W - 4, Y + b * H - 4, 8, 8, "#fff", "#8a6a00")
    p.rect(X, Y - 20, 108, 18, "#ffd54a", None, 2); p.text(X + 6, Y - 6.5, "f · Focal animal", 11.5, "#3b2f00", 600)
    p.circle(x + vw * .15, 94 + 22 + 420 * .32, 7, "none", "#57e08a", 2.5); p.text(x + vw * .15 + 12, 94 + 26 + 420 * .32, "2 · calf", 11.5, "#fff", 600)
    sx, sw = x + vw + 8, w - vw - 8
    hh = video(p, sx, 94, sw, "A", "A", "GH01….MP4", err="paused, exact", h=153, **SCENES["A"])
    hh2 = video(p, sx, 94 + hh + 6, sw, "Old", "Old device", "20261214_….mkv", err="paused, exact", frame="f 1286", h=153, **SCENES["Old"])
    p.text(sx + 6, 94 + hh + hh2 + 28, "Marks stay with the video or sound", 11.5, MUTE); p.text(sx + 6, 94 + hh + hh2 + 44, "they were made on. Changing the", 11.5, MUTE); p.text(sx + 6, 94 + hh + hh2 + 60, "sync moves them along with it.", 11.5, MUTE)
    y = 94 + h + 6; transport(p, x, y, w, False); y += 44; y += overview(p, x, y, w) + 4; ruler(p, x, y, w); top = y; y += 18
    ty = y; y += track(p, x, y, w, "B", "B", "ch 5", 2, 34, 158, shift=.0012, cmap="viridis", marks=False) + 3
    gx, gw = x + 84, w - 84
    p.rect(gx + .152 * gw, ty + 34 + 104, .15 * gw, 44, "#ffd54a", "#ffd54a", 0, 1.8, fo=.13); p.text(gx + .152 * gw, ty + 34 + 100, "w · Whistle, rising", 11.5, "#ffe27a", 600)
    p.rect(gx + .307 * gw, ty, .125 * gw, 192, "#4fc3ff", "#4fc3ff", 0, 1.4, fo=.13); p.text(gx + .307 * gw + 4, ty + 44, "c · Click train", 11.5, "#a9e4ff", 600)
    cursor_line(p, gx + gw * .46, top, y - 3)
    # inspector: one place for the selected mark, the frame's marks and the table
    ix, iw = 1092, 340; p.rect(ix, 52, iw, 840, PANEL, LINE)
    p.text(ix + 14, 76, "Selected mark", 14, INK, 650); p.badge(ix + iw - 12, 63, "on video B", "#d8efec", "#1c665d", right=True)
    field(p, ix + 14, 98, 150, "Session time T", "0:01:04.771"); field(p, ix + 176, 98, 150, "Frame in GH01….MP4", "1 499")
    field(p, ix + 14, 146, 70, "Tag", "f"); field(p, ix + 94, 146, 232, "Label", "turns towards the calf", True)
    for i, (n, v) in enumerate((("x1", "987"), ("y1", "547"), ("x2", "2339"), ("y2", "1109"))): field(p, ix + 14 + i * 79, 194, 73, n, v)
    p.button(ix + 14, 236, "Save", 60, True); p.button(ix + 82, 236, "Delete", 62); p.button(ix + 152, 236, "Copy → next frame", 126); p.text(ix + 288, 252, "Enter", 11, MUTE)
    p.line(ix, 274, ix + iw, 274); p.text(ix + 14, 298, "All marks", 14, INK, 650); p.text(ix + iw - 14, 298, "38 of 38", 11.5, MUTE, 400, "end")
    p.rect(ix + 14, 308, 190, 24, "#fff", "#b8c2cc", 4); p.text(ix + 22, 324, "Filter: tag, label, file…", 11.5, "#9aa5b0"); p.button(ix + 210, 308, "In view ▾", 116)
    yy = 352; p.text(ix + 14, yy, "T", 10.5, MUTE, 600); p.text(ix + 92, yy, "On", 10.5, MUTE, 600); p.text(ix + 142, yy, "Kind", 10.5, MUTE, 600); p.text(ix + 212, yy, "Tag and label", 10.5, MUTE, 600)
    data = [("1:02.93", "B ♪", "time+freq", "w Whistle, rising", "B"), ("1:03.84", "B ♪", "range", "c Click train", "B"), ("1:04.77", "B ▣", "box", "f turns towards th…", "B"), ("1:04.77", "B ▣", "circle", "2 calf", "B"),
            ("1:04.77", "A ▣", "point", "f Focal animal", "A"), ("1:05.15", "all", "instant", "! clicker", "New"), ("1:07.30", "Old ♪", "range", "c Click train", "Old"), ("1:09.02", "A ♪", "time+freq", "w Whistle", "A"), ("1:12.48", "A ▣", "box", "f Focal animal", "A"), ("1:15.00", "all", "range", "n Trial 2 starts", "New")]
    for i, (t, on, k, tg, g) in enumerate(data):
        ry = 362 + i * 25
        if i == 2: p.rect(ix + 6, ry, iw - 12, 24, "#dbeaf7", None, 3)
        p.text(ix + 14, ry + 16, t, 11, mono=True); p.text(ix + 92, ry + 16, on.split()[0], 11, RIG[g], 650)
        if on[-1] == "▣": p.on_picture(ix + 118, ry + 8, RIG[g])
        if on[-1] == "♪": p.on_sound(ix + 118, ry + 8, RIG[g])
        p.text(ix + 142, ry + 16, k, 11, MUTE); p.text(ix + 212, ry + 16, tg, 11)
        p.line(ix + 12, ry + 25, ix + iw - 12, ry + 25, "#eceff2")
    p.on_picture(ix + 14, 632, MUTE); p.text(ix + 30, 640, "picture", 10.5, MUTE); p.on_sound(ix + 80, 632, MUTE); p.text(ix + 140, 640, "all = the whole session", 10.5, MUTE); p.text(ix + 97, 640, "sound", 10.5, MUTE)
    p.line(ix, 654, ix + iw, 654); p.text(ix + 14, 678, "Tags", 14, INK, 650)
    for i, (k, n, c, cnt) in enumerate((("f", "Focal animal", "#ffd54a", 12), ("2", "calf", "#57e08a", 6), ("w", "Whistle", "#ff8a65", 9), ("c", "Click train", "#4fc3ff", 11))):
        ry = 690 + i * 26; p.check(ix + 14, ry + 6); p.rect(ix + 34, ry + 4, 16, 16, c, "#94a3b8", 3); p.text(ix + 60, ry + 16, k, 12, INK, 700); p.text(ix + 82, ry + 16, n, 12); p.text(ix + iw - 16, ry + 16, str(cnt), 11.5, MUTE, 400, "end")
    p.text(ix + 14, 812, "Hold a letter or digit while drawing to tag,", 11, MUTE); p.text(ix + 14, 827, "as in both annotators.", 11, MUTE)
    label(p); p.save("3_mark.jpg")


def sync():
    p = Page(1440, 900); topbar(p, "Grid", "Sync"); x, w = 8, 1076; vw = (w - 8) // 2
    video(p, x, 52, vw, "A", "A", "reference", err="v 21.547 s", frame="f 1291", h=300, seed=3, tint=(120, 132, 138), animals=[], sound=True)
    video(p, x + vw + 8, 52, vw, "B", "B", "being adjusted", err="v 20.971 s", frame="f 1257", h=300, seed=9, tint=(112, 130, 128), animals=[], warn="−15 ms by hand")
    for vx, hx, hy in ((x, .52, .5), (x + vw + 8, .44, .54)):
        cx, cy, y0 = vx + vw * hx, 74 + 300 * hy, 374
        p.poly([(cx - 46, y0), (cx - 30, cy + 20), (cx - 18, cy - 4), (cx + 16, cy - 4), (cx + 34, cy + 22), (cx + 60, y0)], "#b98d74"); p.rect(cx - 13, cy - 40, 25, 62, "#2c3e50", None, 5)
        for r, o in ((30, .16), (18, .3), (9, .9)): p.circle(cx, cy - 46, r, "#49a7ff", o=o)
    y = 52 + 22 + 306; transport(p, x, y, w, False, "0:01:00.722"); y += 46
    # two sounds on top of each other
    p.rect(x, y, w, 22, PANEL, LINE); p.text(x + 10, y + 15, "Compare sound: drag B's curve until the two match", 12, INK, 600)
    p.badge(x + w - 8, y + 3, "drag = 1 ms per pixel here · Alt+← → = 1 ms", "#e6ebf0", MUTE, right=True); y += 22
    gx, gw = x + 84, w - 84; p.rect(x, y, 84, 128, PANEL, LINE); p.text(x + 12, y + 40, "A", 13, RIG["A"], 700); p.text(x + 12, y + 96, "B", 13, RIG["B"], 700); p.rect(gx, y, gw, 128, "#16222e")
    r = np.random.default_rng(4); n = 330; env = .1 + .1 * r.random(n)
    for c, a, d in ((60, .8, 7), (128, .5, 5), (171, .95, 9), (240, .6, 6), (288, .75, 8)): env += a * np.exp(-np.clip(np.arange(n) - c, 0, None) / d) * (np.arange(n) >= c)
    for g, base, off, sgn in (("A", y + 62, 0, -1), ("B", y + 66, 0, 1)):
        pts = [(gx + min(gw, max(0, (i + off) * gw / n)), base + sgn * 56 * min(1, e)) for i, e in enumerate(env)]
        p.poly([(gx, base)] + pts + [(gx + gw, base)], RIG[g], o=.9)
    p.line(gx + 171 * gw / n, y + 2, gx + 171 * gw / n, y + 126, "#fff", 1, "3 3"); p.line(gx + 176 * gw / n, y + 2, gx + 176 * gw / n, y + 126, "#ffd54a", 1, "3 3"); p.text(gx + 176 * gw / n + 6, y + 14, "B was here, 15 ms late", 11.5, "#ffd54a", 600)
    y += 134; ruler(p, x, y, w, 60, 4); top = y; y += 18
    y += track(p, x, y, w, "A", "A", "ch 5", 11, 28, 100, cursor=.18, marks=False) + 3; y += track(p, x, y, w, "B", "B", "ch 5", 12, 28, 100, marks=False, shift=.003) + 3
    for k in (0, 1): p.rect(gx + gw * .18, top + 18 + 28 + k * 131 + 62, gw * .366, 2.5, "#fff2a8"); p.text(gx + gw * .18 + 6, top + 18 + 28 + k * 131 + 58, "lighter tone", 10.5, "#fff2a8")
    cursor_line(p, gx + gw * .18, top, y - 3)
    ix, iw = 1092, 340; p.rect(ix, 52, iw, 840, PANEL, LINE); p.text(ix + 14, 76, "Sync", 14, INK, 650); p.text(ix + iw - 14, 76, "against A, the clock", 11.5, MUTE, 400, "end")
    p.rect(ix + 10, 88, iw - 20, 62, "#fff8e6", "#e2c16b", 5); p.text(ix + 20, 107, "B: −15 ms by hand, not saved yet", 12, "#7a4b00", 650); p.text(ix + 20, 124, "session_sync.csv stays as it is. Your shift goes", 11, "#7a4b00"); p.text(ix + 20, 139, "into its own file and is shown while in use.", 11, "#7a4b00")
    p.text(ix + 14, 176, "Source", 11, MUTE); p.button(ix + 62, 161, "B: recorder and camera ▾", 190); p.text(ix + 14, 204, "Move", 11, MUTE)
    bx = ix + 62
    for t in ("−10", "−1", "+1", "+10"): bx = p.button(bx, 189, t, 38) - 2
    p.text(bx + 6, 205, "ms", 11.5, MUTE)
    field(p, ix + 14, 234, 98, "Start on T (s)", "0.3462", True); field(p, ix + 122, 234, 98, "Drift (ppm)", "−3.660"); field(p, ix + 230, 234, 96, "Picture lag (s)", "0")
    p.line(ix, 280, ix + iw, 280); p.text(ix + 14, 302, "Match by sound", 13, INK, 650); p.button(ix + 14, 312, "Find the match", 112, True); p.text(ix + 136, 328, "53 of 63 pieces agree", 11.5, "#1c6b39", 600)
    cy0 = 420; pts = [(ix + 14 + i * 312 / 200, cy0 - 62 * (.12 + .06 * math.sin(i * 1.7) * math.cos(i * .33) + .85 * math.exp(-((i - 118) / 3.2) ** 2))) for i in range(201)]
    p.line(ix + 14, cy0, ix + iw - 14, cy0, "#b8c2cc"); p.poly(pts, "none", BLUE, 1.5, close=False); p.text(ix + 14 + 118 * 1.56, cy0 - 64, "best match", 10.5, BLUE, 600, "middle"); p.text(ix + 14, cy0 + 14, "−2 s", 10, MUTE); p.text(ix + iw - 14, cy0 + 14, "+2 s", 10, MUTE, 400, "end"); p.text(ix + iw / 2, cy0 + 14, "shift of B", 10, MUTE, 400, "middle")
    p.line(ix, 448, ix + iw, 448); p.text(ix + 14, 470, "Sync points", 13, INK, 650); p.button(ix + iw - 118, 455, "Add at cursor", 104)
    for i, (a, b, c, d) in enumerate((("Where", "T", "B, in its file", "left over"), ("lighter on", "60.722", "60.376", "+0.4 ms"), ("clicker 1", "64.770", "64.424", "−0.9 ms"), ("lighter, end", "1832.709", "342.414", "+0.5 ms"))):
        ry = 496 + i * 22; f, wt = (MUTE, 600) if i == 0 else (INK, 400)
        p.text(ix + 14, ry, a, 11, f, wt); p.text(ix + 158, ry, b, 11, f, wt, "end"); p.text(ix + 236, ry, c, 11, f, wt, "end"); p.text(ix + iw - 14, ry, d, 11, f, wt, "end")
    p.text(ix + 14, 584, "One point sets the start. Two or more also set the drift.", 11, MUTE)
    p.line(ix, 598, ix + iw, 598); p.text(ix + 14, 620, "Where this sync comes from", 13, INK, 650)
    for i, (a, b) in enumerate((("Rig to rig", "session_sync.csv, sound+lighter, ok, ±10 ms"), ("Camera", "B/sync_delay.csv, +65.8 ppm"), ("By hand", "−15 ms on the start"))): p.text(ix + 14, 642 + i * 19, a, 11, MUTE); p.text(ix + 84, 642 + i * 19, b, 11)
    p.line(ix, 696, ix + iw, 696); p.text(ix + 14, 718, "How well it plays", 13, INK, 650)
    for i, (n, a, b) in enumerate((("A", "2 ms", "8 ms"), ("B", "4 ms", "11 ms"), ("Old", "9 ms", "31 ms"))):
        ry = 740 + i * 20; p.text(ix + 14, ry, n, 11.5, RIG[n], 700); p.text(ix + 60, ry, f"usually {a}", 11); p.text(ix + 150, ry, f"worst {b}", 11); p.rect(ix + 236, ry - 8, 88, 7, "#e6ebf0", None, 3); p.rect(ix + 236, ry - 8, 88 * float(b.split()[0]) / (50 if n == "Old" else 17), 7, "#4caf76", None, 3)
    p.text(ix + 14, 802, "Bar = share of one frame of that camera", 10.5, MUTE); p.button(ix + 14, 822, "Save my shift", 104, True); p.button(ix + 126, 822, "Undo it", 70); p.button(ix + 204, 822, "Save report", 92)
    label(p); p.save("4_sync.jpg")


def missing():
    p = Page(1440, 900); topbar(p)
    rows = [("A", "A", "ok", ["GoPro · 4 files · 59.94 fps", "Zoom F6 · 3 files · 192 kHz"], True, True), ("B", "B", "check", ["GoPro · 4 files · 59.94 fps", "Zoom F6 · 3 files · 192 kHz", "weaker evidence, ±0.25 s"], False, True),
            ("Old", "Old device", "no picture", ["5 of 6 videos linked", "6 recordings · 500 kHz"], False, True), ("New", "New", "failed", ["not lined up, no start time", "open on its own instead"], False, False)]
    def notes(y):
        p.rect(16, y, 188, 126, "#fff8e6", "#e2c16b", 5); p.text(26, y + 18, "3 things are missing", 12, "#7a4b00", 650)
        for i, t in enumerate(("Old_device: no folder with that", "name. Using Old_device_temp.", "20261214_…6.mkv: no row in", "sync_delay.csv", "New: no match with the others")): p.text(26, y + 38 + i * 16, t, 10.5, "#7a4b00")
    sources(p, 8, 52, 204, 840, rows, notes)
    x, w, vw = 220, 1212, 398
    video(p, x, 52, vw, "A", "A", "GH04….MP4", sound=True, frame="f 11931", **SCENES["A"])
    video(p, x + vw + 9, 52, vw, "B", "B", "GH04….MP4", err="−4 ms", frame="f 11898", warn="CHECK ±0.25 s", **SCENES["B"])
    ox = x + 2 * (vw + 9); p.rect(ox, 52, vw, 22, "#fff", LINE); p.rect(ox, 52, 4, 22, RIG["Old"]); p.text(ox + 12, 67, "Old device", 12, INK, 650); p.rect(ox, 74, vw, 224, "#1a2430")
    p.text(ox + vw / 2, 170, "No picture for this recording", 15, "#e6ebf0", 600, "middle"); p.text(ox + vw / 2, 192, "It has no row in sync_delay.csv, so its video can't be placed.", 11.5, "#9fb0c0", 400, "middle"); p.text(ox + vw / 2, 209, "Its sound is below and is lined up.", 11.5, "#9fb0c0", 400, "middle")
    y = 306; transport(p, x, y, w, clock="0:30:32.709"); y += 44; y += overview(p, x, y, w, cursor=.93) + 6; ruler(p, x, y, w, 1830); top = y; y += 18
    y += track(p, x, y, w, "A", "A", "ch 5", 21, 32, 78) + 4; y += track(p, x, y, w, "B", "B", "ch 5", 22, 32, 78, shift=.0012) + 4
    oy = y; y += track(p, x, y, w, "Old", "Old device", "ch 3", 23, 32, 78, top="250 kHz", reach=.62, gap=(.63, .756)) + 4
    gx, gw = x + 84, w - 84; p.text(gx + gw * .693, oy + 60, "not recording for 0.8 s", 11.5, "#c5d0da", 500, "middle")
    cursor_line(p, gx + gw * .46, top, y - 4)
    p.rect(x, y + 4, w, 40, "#fdf1f1", "#e3b4b4", 4); p.rect(x, y + 4, 4, 40, RIG["New"]); p.text(x + 14, y + 29, "New is not lined up, so it is kept out of the shared view.", 12.5, "#7d1f1f", 600); p.button(x + 400, y + 12, "Open it on its own", 134); p.button(x + 542, y + 12, "Line it up…", 92)
    label(p); p.save("5_missing.jpg")


def small():
    p = Page(1240, 860, "#e3e8ed")
    def phone(x, title):
        p.rect(x, 40, 370, 780, "#10161d", None, 34); p.rect(x + 10, 50, 350, 760, BG, None, 26); p.text(x + 185, 28, title, 13.5, INK, 650, "middle"); return x + 10, 350
    x, w = phone(30, "Phone, watching")
    p.text(x + 16, 82, "16 Dec 2026", 14, INK, 650); p.button(x + w - 76, 66, "Menu", 62)
    video(p, x + 6, 98, w - 12, "A", "A", "GH01….MP4", sound=True, dots=[(.46, .47, 6, 0, 1), (.49, .49, 5, 1, .8), (.76, .33, 5, 3, .9)], **SCENES["A"])
    video(p, x + 6, 326, 166, "B", "B", "", err="−4 ms", frame="f 1499", **SCENES["B"]); video(p, x + 178, 326, 166, "Old", "Old device", "", err="+9 ms", frame="f 1286", **SCENES["Old"])
    p.text(x + w / 2, 460, "Tap a small one to make it the large one", 11, MUTE, 400, "middle")
    def strip(y, rig, name, seed, top, reach=1.0):
        track(p, x + 6, y, w - 12, rig, name, "", seed, 24, 56, gutter=34, top="", reach=reach)
    ruler(p, x + 6, 472, w - 12, 62, 3, 34); strip(490, "A", "A", 1, "96"); strip(574, "B", "B", 2, "96")
    cursor_line(p, x + 40 + (w - 46) * .46, 472, 654); overview(p, x + 6, 664, w - 12)
    p.rect(x + 6, 732, w - 12, 64, PANEL, LINE, 12); p.button(x + 20, 748, "◀", 44, h=34); p.rect(x + 72, 746, 64, 38, BLUE, None, 8); p.pause(x + 98, 759); p.button(x + 144, 748, "▶", 44, h=34); p.text(x + 206, 770, "0:01:04.7", 16, INK, 600, mono=True); p.text(x + 314, 770, "1×", 13, MUTE)
    x, w = phone(434, "Phone, marking")
    p.text(x + 16, 82, "Mark on B", 14, INK, 650); p.button(x + w - 66, 66, "Done", 52, True)
    video(p, x + 6, 98, w - 12, "B", "B", "GH01….MP4", err="paused, exact", frame="f 1499", **SCENES["B"]); X, Y = x + 6 + 338 * .365, 120 + 190 * .36
    p.rect(X, Y, 338 * .5, 190 * .37, "#ffd54a", "#ffd54a", 0, 2, fo=.13)
    for a in (0, 1):
        for b in (0, 1): p.circle(X + a * 169, Y + b * 70, 9, "#fff", "#8a6a00", 1.5)
    bx = x + 10
    for t in ("Select", "Point", "Box", "Circle", "Sound"): bx = p.button(bx, 322, t, 62, t == "Box", 34)
    p.rect(x + 6, 368, w - 12, 372, PANEL, LINE, 12); p.rect(x + w / 2 - 18, 375, 36, 4, "#c4ccd4", None, 2); p.text(x + 20, 404, "Selected mark", 14, INK, 650)
    field(p, x + 20, 426, 146, "Session time T", "0:01:04.771"); field(p, x + 178, 426, 146, "Frame", "1 499"); field(p, x + 20, 478, 70, "Tag", "f"); field(p, x + 102, 478, 222, "Label", "turns towards the calf")
    for i, (k, n, c) in enumerate((("f", "Focal", "#ffd54a"), ("2", "calf", "#57e08a"), ("w", "Whistle", "#ff8a65"), ("c", "Clicks", "#4fc3ff"))): p.rect(x + 20 + i * 78, 532, 70, 36, c, None, 8); p.text(x + 55 + i * 78, 555, f"{k} {n}", 11.5, "#22282e", 650, "middle")
    p.text(x + 20, 588, "Tap a tag instead of holding a key", 11, MUTE); p.button(x + 20, 604, "Save", 96, True, 36); p.button(x + 126, 604, "Delete", 90, h=36); p.button(x + 226, 604, "Next frame", 98, h=36)
    p.text(x + 20, 672, "Table, tags, display and sync open in this", 11.5, MUTE); p.text(x + 20, 688, "same sheet, from the menu.", 11.5, MUTE)
    p.rect(x + 6, 748, w - 12, 48, PANEL, LINE, 12); p.button(x + 14, 756, "◀ frame", 74, h=32); p.button(x + 94, 756, "frame ▶", 74, h=32); p.text(x + 184, 777, "0:01:04.771", 14, INK, 600, mono=True)
    x = 840; p.text(x, 74, "What changes on a small screen", 16, INK, 650)
    for i, (a, b) in enumerate((("One large picture", "the others are small or hidden, and hidden"), ("", "ones are not decoded at all"), ("Side panels become a sheet", "that slides up from the bottom"), ("Sound rows are lower", "and start with the shown rigs only"), ("Bigger targets", "handles and buttons are at least 34 px"), ("Tags are buttons", "because there is no key to hold"),
                                ("Smaller copies", "phones get the 1280-wide copies, never"), ("", "the 4K originals"))):
        y = 108 + i * 42 - (22 if i > 0 else 0) - (22 if i > 6 else 0) + (0 if i < 2 else 6)
        if a: p.circle(x + 4, y - 5, 3, BLUE); p.text(x + 16, y, a, 13, INK, 650)
        p.text(x + 16, y + 17, b, 12, MUTE)
    y = 470; p.rect(x, y, 372, 96, "#fff8e6", "#e2c16b", 6); p.text(x + 14, y + 24, "Limit", 13, "#7a4b00", 650)
    for i, t in enumerate(("Older iPhones and iPads can't open a folder, only", "files, so a whole session is easier on a computer.", "Phones are for looking and small fixes.")): p.text(x + 14, y + 44 + i * 17, t, 12, "#7a4b00")
    label(p); p.save("6_small.jpg")


def timeline():
    """How files, gaps, start and drift become one session clock."""
    p = Page(1240, 560, "#ffffff"); p.text(24, 34, "Everything becomes a clip on one clock T", 18, INK, 700)
    p.text(24, 56, "A clip is: this file, from here to there, starts at this T, runs this much faster or slower. Nothing else needs to know about rigs.", 12.5, MUTE)
    gx, gw = 210, 1000; X = lambda t: gx + (t + 40) / 460 * gw
    p.line(gx, 88, gx + gw, 88, INK, 1.4)
    for t in range(0, 421, 60): p.line(X(t), 84, X(t), 92, INK); p.text(X(t), 78, f"T = {t} s", 11, INK, 500, "middle")
    lanes = [("A", "A sound", [(0, 420, "261216_001_0001.WAV")]), ("A", "A picture", [(39.2, 420, "GH01….MP4")]), ("B", "B sound", [(.35, 420, "261216_001_0001.WAV")]), ("B", "B picture", [(39.4, 420, "GH01….MP4")]),
             ("Old", "Old sound", [(.32, 360.3, "20261214_15.33.43_log.flac"), (361.1, 420, "…15.39.44_log.flac")]), ("Old", "Old picture", [(.17, 360.3, "20261214_15.33.43.mkv"), (361.1, 420, "…15.39.44.mkv")]), ("New", "any phone video", [(118, 246, "IMG_2041.MOV")])]
    for i, (g, n, clips) in enumerate(lanes):
        y = 106 + i * 40; p.text(gx - 14, y + 19, n, 12.5, RIG[g], 650, "end")
        for a, b, f in clips: p.rect(X(a), y, X(b) - X(a), 28, RIG[g], None, 4, o=.22); p.rect(X(a), y, X(b) - X(a), 28, "none", RIG[g], 4, 1.2); p.text(X(a) + 8, y + 18, f, 11, INK)
    p.text(X(-1) , 172 - 28 + 18, "not filmed", 10.5, MUTE); p.text(X(-1), 172 + 80 - 28 + 18, "not filmed", 10.5, MUTE)
    t = 200; p.line(X(t), 92, X(t), 392, "#ff3b30", 1.8); p.poly([(X(t) - 6, 92), (X(t) + 6, 92), (X(t), 100)], "#ff3b30"); p.text(X(t) + 8, 104, "one cursor", 11, "#c62828", 600)
    p.line(X(360.7), 262, X(360.7), 350, "#7a5bc0", 1.2, "3 3"); p.text(X(360.7), 402, "0.8 s pause: the panel says so,", 11, RIG["Old"], 600, "middle"); p.text(X(360.7), 416, "the clock and the others go on", 11, RIG["Old"], 600, "middle")
    y = 440; bw = 292
    for i, (h, l1, l2, l3) in enumerate((("Where a clip's place comes from", "session_sync.csv and sync_delay.csv,", "a sync by sound, your sync points,", "or typed in by hand"), ("The clock", "the computer's sound clock runs T,", "also in pauses and with no sound on,", "so changing the audible rig moves nothing"),
                                          ("Sound follows the clock", "samples are placed at their exact T;", "drift is taken out while resampling,", "with no jump at a file change"), ("Pictures follow the clock", "small speed changes keep each one", "within one of its frames; paused, each", "shows exactly the frame that belongs to T"))):
        x = 24 + i * (bw + 9); p.rect(x, y, bw, 88, BG, LINE, 6); p.text(x + 12, y + 22, h, 13, INK, 650)
        for k, t in enumerate((l1, l2, l3)): p.text(x + 12, y + 42 + k * 16, t, 11.5, MUTE)
    p.save("0_clock.jpg")


if __name__ == "__main__":
    for f in (timeline, grid, focus, annotate, sync, missing, small): f()
