"""A tiny diagram kit: boxes in HTML, links in SVG, saved as PNG with Playwright."""
import base64, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
FONT = HERE.parents[2] / ("home-base/node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2")
TEAL, INK, SOFT, AMBER, PAGE = "#1d5c63", "#17282a", "#4a5f62", "#b86e00", "#eef3f3"
CSS = """
@font-face{font-family:A;src:url(data:font/woff2;base64,%s) format('woff2');font-weight:200 800}
*{box-sizing:border-box;margin:0}body{font-family:A;color:#17282a;background:#fff;position:relative;width:%dpx;height:%dpx;overflow:hidden}
h1{position:absolute;left:40px;top:30px;font-size:44px;font-weight:700;letter-spacing:-.01em}
.sub{position:absolute;left:40px;top:86px;font-size:23px;color:#4a5f62;white-space:nowrap}
.zone{position:absolute;border-radius:18px;background:#eef3f3;border:3px solid #1d5c63}
.zone.future{background:#fff8ea;border:3px dashed #d98a10}.zone.plain{border-color:#c3d0d1}
.zone>b{position:absolute;left:22px;top:13px;font-size:26px;font-weight:700;white-space:nowrap}.zone>b small{font-size:20px;font-weight:450;color:#4a5f62;margin-left:10px}.note{position:absolute;font-size:19px;color:#4a5f62;white-space:nowrap}.note.future{color:#8a5200}.key .pill{margin:0;translate:none}
.pill{display:inline-block;margin-left:12px;translate:0 -3px;padding:3px 14px;border-radius:99px;font-size:18px;font-weight:700;color:#fff;background:#1d5c63;white-space:nowrap}
.pill.future{background:#ffc45c;color:#17282a}
.n{position:absolute;border-radius:12px;background:#fff;border:2.5px solid #1d5c63;padding:9px 13px;display:flex;flex-direction:column;justify-content:center;font-size:19px;line-height:1.24;color:#35494c}
.n b{font-size:22px;color:#17282a;line-height:1.2;margin-bottom:2px}.n.future{border:2.5px dashed #d98a10;background:#fffdf8}
.n.new{background:#ffc45c;border-color:#ffc45c;color:#3b2a06}.n.maybe{border:2.5px dashed #1d5c63;background:#fff}
.n.data{background:#dfeaeb;border-color:#dfeaeb}.n.data.future{background:#ffefcc;border:2.5px dashed #d98a10}
.n ul{padding-left:20px;margin-top:3px}.n li{margin:2px 0}.n li::marker{color:#1d5c63}.n li.f{color:#7a4a00}.n li.f::marker{color:#d98a10}
.l{position:absolute;translate:-50%% -50%%;font-size:18px;line-height:1.18;text-align:center;padding:2px 7px;border-radius:6px;font-weight:560;color:#1d5c63;white-space:pre}
.l.future{color:#8a5200}
.key{position:absolute;display:flex;gap:12px;align-items:center;font-size:20px;white-space:nowrap}
svg{position:absolute;inset:0}
"""

class Page:
    def __init__(self, w, h, title, sub): self.w, self.h, self.body, self.links, self.box = w, h, [f"<h1>{title}</h1><p class=sub>{sub}</p>"], [], {}
    def raw(self, s): self.body.append(s)
    def zone(self, x, y, w, h, title, pill="", kind="", small=""):
        p = f"<span class='pill {kind}'>{pill}</span>" if pill else ""
        self.raw(f"<div class='zone {kind}' style='left:{x}px;top:{y}px;width:{w}px;height:{h}px'><b>{title}<small>{small}</small>{p}</b></div>")
    def node(self, id, x, y, w, h, title, text="", kind=""):
        self.box[id] = (x, y, w, h)
        self.raw(f"<div class='n {kind}' data-id='{id}' style='left:{x}px;top:{y}px;width:{w}px;height:{h}px'><b>{title}</b><span>{text}</span></div>")
    def at(self, id, side, off=0):
        x, y, w, h = self.box[id]
        return {"l": (x, y + h / 2 + off), "r": (x + w, y + h / 2 + off), "t": (x + w / 2 + off, y), "b": (x + w / 2 + off, y + h)}[side]
    def link(self, a, b, via=(), label="", lx=None, ly=None, kind="", both=False, bg="#eef3f3"):
        """a and b are (id, side, offset) or points. via lists ('x', v) or ('y', v) legs, drawn at right angles."""
        p, q = (self.at(*a) if isinstance(a[0], str) else a), (self.at(*b) if isinstance(b[0], str) else b)
        pts = [p]
        for axis, v in via: pts.append((v, pts[-1][1]) if axis == "x" else (pts[-1][0], v))
        last = pts[-1]
        if last[0] != q[0] and last[1] != q[1]: pts.append((q[0], last[1]) if (via and via[-1][0] == "y") or (not via and False) else (last[0], q[1]))
        pts.append(q)
        d, r = f"M{pts[0][0]} {pts[0][1]}", 12
        for i in range(1, len(pts) - 1):
            (x0, y0), (x1, y1), (x2, y2) = pts[i - 1], pts[i], pts[i + 1]
            def toward(xa, ya, k):
                import math; n = math.hypot(xa - x1, ya - y1) or 1; k = min(k, n / 2); return x1 + (xa - x1) / n * k, y1 + (ya - y1) / n * k
            s, e = toward(x0, y0, r), toward(x2, y2, r); d += f" L{s[0]:.1f} {s[1]:.1f} Q{x1} {y1} {e[0]:.1f} {e[1]:.1f}"
        d += f" L{pts[-1][0]} {pts[-1][1]}"
        c = "#d98a10" if kind == "future" else TEAL
        m = "f" if kind == "future" else "s"
        self.links.append(f"<path d='{d}' fill='none' stroke='{c}' stroke-width='3' {'stroke-dasharray=\"9 7\"' if kind in ('future', 'maybe') else ''} marker-end='url(#{m})' {'marker-start=\"url(#' + m + ')\"' if both else ''}/>")
        if label:
            mid = pts[len(pts) // 2 - 1], pts[len(pts) // 2]
            x = lx if lx is not None else (mid[0][0] + mid[1][0]) / 2; y = ly if ly is not None else (mid[0][1] + mid[1][1]) / 2
            self.raw(f"<span class='l {kind}' style='left:{x}px;top:{y}px;background:{bg}'>{label}</span>")
    def save(self, path, scale=2):
        marks = "".join(f"<marker id='{i}' viewBox='0 0 10 10' refX='8.6' refY='5' markerWidth='5.2' markerHeight='5.2' orient='auto-start-reverse'><path d='M0 0L10 5L0 10z' fill='{c}'/></marker>" for i, c in (("s", TEAL), ("f", "#d98a10")))
        zones = [b for b in self.body if "class='zone" in b]; rest = [b for b in self.body if "class='zone" not in b]
        doc = f"<!doctype html><meta charset=utf-8><style>{CSS % (base64.b64encode(FONT.read_bytes()).decode(), self.w, self.h)}</style>{''.join(zones)}<svg width={self.w} height={self.h}><defs>{marks}</defs>{''.join(self.links)}</svg>{''.join(rest)}"
        with sync_playwright() as p:
            b = p.chromium.launch(); g = b.new_page(viewport={"width": self.w, "height": self.h}, device_scale_factor=scale); g.set_content(doc); g.evaluate("document.fonts.ready"); g.wait_for_timeout(200)
            # anything that does not fit is a mistake worth knowing about
            print(path, "too full:", g.evaluate("[...document.querySelectorAll('.n')].filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>e.dataset.id)"),
                  "labels on boxes:", g.evaluate("""(()=>{const R=e=>e.getBoundingClientRect(),n=[...document.querySelectorAll('.n')],o=[];document.querySelectorAll('.l').forEach(l=>{const a=R(l);n.forEach(e=>{const b=R(e);if(a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1)o.push(l.textContent.slice(0,18)+' / '+e.dataset.id)})});const L=[...document.querySelectorAll('.l')];L.forEach((l,i)=>L.slice(i+1).forEach(m=>{const a=R(l),b=R(m);if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)o.push(l.textContent+' x '+m.textContent)}));return o})()"""))
            g.screenshot(path=HERE.parent / path); b.close()
