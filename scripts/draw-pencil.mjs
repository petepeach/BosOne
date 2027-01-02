// Draws the pencil version of the opening drawing into components/home/lines/. Run it again after a change in components/home/scene.ts:
//   node scripts/draw-pencil.mjs
// The lines wobble a little. A filter in the page can do that too, but Safari on a phone then stops for a third of a second
// every time the screen gets higher or lower. So the wobble is worked out here, once. It needs the Chromium of the browser tests.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { scene } from "../components/home/scene.ts";

// The wobble has the same size on every screen, so each kind of screen gets its own lines: the screen they are made for, and its sharpness.
const SCREENS = {
  "tall-phone": { tall: true, width: 440, height: 775, dots: 3 },
  "tall-tablet": { tall: true, width: 820, height: 1180, dots: 2 },
  "wide-low": { tall: false, width: 956, height: 380, dots: 3, hide: ".float" }, // home.css hides the same shuttle
  wide: { tall: false, width: 1440, height: 900, dots: 2 },
};
const PAPER = "#f7fafd"; // --paper in globals.css
const LINE = "#93aac5";
const PENCIL = `
  * { fill: ${PAPER}; stroke: ${LINE}; stroke-width: 1.7; }
  [fill="none"] { fill: none; }
  .str, .wl { stroke-width: 1; opacity: 0.7; }
  ellipse[opacity] { stroke: none; fill: #dce8f3; }`;

/** The noise of feTurbulence, as the SVG standard describes it, with two octaves. Only its fourth channel, which moves the lines. */
function noiseOf(seed, frequency) {
  const SIZE = 256;
  let last = seed;
  const random = () => {
    last = 16807 * (last % 127773) - 2836 * Math.floor(last / 127773);
    if (last <= 0) last += 2147483647;
    return last;
  };
  const order = Array.from({ length: SIZE }, (_, i) => i);
  let slopes;
  for (let channel = 0; channel < 4; channel++) {
    slopes = Array.from({ length: SIZE }, () => {
      const x = ((random() % (2 * SIZE)) - SIZE) / SIZE;
      const y = ((random() % (2 * SIZE)) - SIZE) / SIZE;
      const length = Math.hypot(x, y);
      return [x / length, y / length];
    });
  }
  for (let i = SIZE - 1; i > 0; i--) {
    const j = random() % SIZE;
    [order[i], order[j]] = [order[j], order[i]];
  }
  const at = (i) => order[i & 255];
  const ease = (t) => t * t * (3 - 2 * t);
  const mix = (t, a, b) => a + t * (b - a);
  const octave = (x, y) => {
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const [dx, dy] = [x - x0, y - y0];
    const slope = (i, j) => {
      const [sx, sy] = slopes[at(at(x0 + i) + y0 + j)];
      return (dx - i) * sx + (dy - j) * sy;
    };
    return mix(ease(dy), mix(ease(dx), slope(0, 0), slope(1, 0)), mix(ease(dx), slope(0, 1), slope(1, 1)));
  };
  return (x, y) => octave(x * frequency, y * frequency) + octave(2 * x * frequency, 2 * y * frequency) / 2;
}
const noise = noiseOf(4, 0.022);

/** Leaves out the points that are on the line between their neighbours. */
function simpler(points, far) {
  const [[ax, ay], [bx, by]] = [points[0], points.at(-1)];
  const length = Math.hypot(bx - ax, by - ay);
  let worst = 0, index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const off = length ? Math.abs((by - ay) * (x - ax) - (bx - ax) * (y - ay)) / length : Math.hypot(x - ax, y - ay);
    if (off > worst) [worst, index] = [off, i];
  }
  if (worst <= far) return [points[0], points.at(-1)];
  return [...simpler(points.slice(0, index + 1), far).slice(0, -1), ...simpler(points.slice(index), far)];
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, screen] of Object.entries(SCREENS)) {
  const source = scene(screen.tall);
  const [width, full] = source.match(/viewBox="0 0 (\d+) (\d+)"/).slice(1).map(Number);
  const height = screen.tall ? 1500 : 900;
  const scale = Math.max(screen.width / width, screen.height / height);
  // Where the drawing starts on that screen. See home.css.
  const left = screen.tall ? (screen.width - width * scale) / 2 : 0;
  const top = screen.height - height * scale;

  await page.setContent(`<style>svg { width: ${width}px; height: ${full}px; display: block; } ${PENCIL} ${screen.hide ?? ".none"} { display: none; }</style>${source}`);
  // Every shape as rows of points, at most a pixel and a half apart, in the numbers of the drawing.
  const shapes = await page.evaluate((gap) => {
    const svg = document.querySelector("svg");
    return [...svg.querySelectorAll("path, rect, ellipse, circle")].filter((e) => !e.matches(".bg") && e.getClientRects().length && e.getAttribute("rx") !== "0").map((e) => {
      const style = getComputedStyle(e);
      const to = e.getCTM();
      const size = Math.sqrt(Math.abs(to.a * to.d - to.b * to.c));
      // A path can have several parts. The length of a path jumps between them, so each part is measured alone.
      // A part that is only a start point draws nothing.
      const parts = e.matches("path") ? e.getAttribute("d").match(/M[^M]+/g).filter((d) => /[a-z]/i.test(d.slice(1))) : [null];
      const rows = parts.map((d) => {
        const part = d ? document.createElementNS(svg.namespaceURI, "path") : e;
        if (d) part.setAttribute("d", d);
        const length = part.getTotalLength();
        const steps = Math.max(1, Math.ceil((length * size) / gap));
        const points = Array.from({ length: steps + 1 }, (_, i) => {
          const p = part.getPointAtLength((length * i) / steps).matrixTransform(to);
          return [p.x, p.y];
        });
        return { points, closed: !d || /Z\s*$/.test(d) };
      });
      const line = style.stroke === "none" ? 0 : parseFloat(style.strokeWidth) * size;
      return { rows, line, fill: style.fill, opacity: style.opacity, cap: style.strokeLinecap, join: style.strokeLinejoin };
    });
  }, 1.5 / scale);

  const moved = ([x, y]) => {
    const [px, py] = [left + x * scale, top + y * scale];
    let off = 0;
    for (let i = 0; i < 3; i++) off = 1.5 * noise(px - off, py - off);
    off = Math.round(off * screen.dots) / screen.dots; // the filter moves whole dots, which gives the lines their small breaks
    return [x - off / scale, y - off / scale];
  };
  const short = (n) => String(Math.round(n * 10) / 10).replace(/^(-?)0\./, "$1.");
  const PLAIN = "rgb(247, 250, 253)";
  const drawn = shapes.map(({ rows, line, fill, opacity, cap, join }) => {
    const d = rows.map(({ points, closed }) => {
      const kept = simpler(points.map(moved), 0.06 / scale);
      if (!kept.some(([x, y]) => x > -9 && x < width + 9 && y > -9 && y < full + 9)) return "";
      let [lx, ly] = [0, 0];
      const text = kept.map(([x, y], i) => {
        const [nx, ny] = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
        const step = i ? `${short(nx - lx)} ${short(ny - ly)}` : `M${short(nx)} ${short(ny)}l`;
        [lx, ly] = [nx, ny];
        return step;
      });
      return (text[0] + text.slice(1).join(" ")).replaceAll(" -", "-") + (closed ? "z" : "");
    }).join("");
    if (!d) return "";
    const other = [
      fill !== PLAIN && ["fill", fill === "none" ? "none" : "#dce8f3"],
      line ? ["stroke-width", +line.toFixed(2)] : ["stroke", "none"],
      opacity !== "1" && ["opacity", opacity],
      cap !== "round" && line && ["stroke-linecap", cap],
      join !== "round" && line && ["stroke-linejoin", join],
    ].filter(Boolean).map(([key, value]) => ` ${key}="${value}"`).join("");
    return `<path${other} d="${d}"/>`;
  }).join("");
  const file = `components/home/lines/${name}.svg`;
  const text = `<svg xmlns="http://www.w3.org/2000/svg" data-scene="${createHash("sha1").update(source).digest("hex")}" width="${width}" height="${full}" viewBox="0 0 ${width} ${full}"><g fill="${PAPER}" stroke="${LINE}" stroke-linecap="round" stroke-linejoin="round">${drawn}</g></svg>\n`;
  writeFileSync(file, text);
  console.log(file, `${Math.round(text.length / 1024)} KB`);
}
await browser.close();
