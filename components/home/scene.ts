// The opening drawing of the home page: Bangkok, a court and the BOS panda. BOS drew it, so it needs no credit.
// It is inline SVG, not an image file, so the page can move, pause and turn it into a pencil drawing.
// The numbers are positions in the drawing. Every value comes from this file, never from a person or the database.
const C = {
  ink: "#1D3557",
  coal: "#33435C",
  paper: "#FFFFFF",
  sky: "#DCEBF7",
  sky2: "#B5D3EC",
  blue: "#5B9BD8",
  deep: "#1F55A5",
  mint: "#CFE8DF",
  mint2: "#9CCBB9",
  butter: "#F5E4B3",
  peach: "#F4D8CA",
  coral: "#DF9A86",
  lilac: "#DFDBF1",
  lilac2: "#B7AEDD",
  pink: "#EFCBD0",
  navy: "#12264A",
};
const n1 = (x: number) => +x.toFixed(1);
const pen = (w = 6) =>
  `stroke="${C.ink}" stroke-width="${n1(w * 0.55)}" stroke-linejoin="round" stroke-linecap="round"`;
const put = (s: string, x: number, y: number, k = 1, r = 0, ox = 130, oy = 200) =>
  `<g transform="translate(${x} ${y}) rotate(${r} ${ox * k} ${oy * k}) scale(${k})">${s}</g>`;
const windows = (x: number, y: number, w: number, h: number, dx: number, dy: number, c: string) => {
  let s = "";
  for (let j = y; j < y + h - 6; j += dy)
    for (let i = x; i < x + w - 6; i += dx)
      s += `<rect x="${n1(i)}" y="${n1(j)}" width="${(dx * 0.52) | 0}" height="${(dy * 0.5) | 0}" rx="2" fill="${c}"/>`;
  return s;
};
const bld = (x: number, b: number, w: number, h: number, c: string) =>
  `<rect x="${x}" y="${b - h}" width="${w}" height="${h + 40}" rx="7" fill="${c}" ${pen(4)}/>${windows(x + 12, b - h + 18, w - 20, h - 30, 24, 30, "#fff")}`;
const prang = (x: number, b: number, k: number, c = C.butter) =>
  put(
    `<path d="M0 0H200L186 -34H14ZM24 -34H176L160 -70H40ZM54 -70C62 -120 78 -150 84 -196Q88 -232 100 -246Q112 -232 116 -196C122 -150 138 -120 146 -70ZM100 -246V-286" fill="${c}" ${pen(5)}/><path d="M66 -100H134M74 -128H126M80 -156H120M85 -186H115M30 -17H170M50 -52H150" fill="none" ${pen(3.5)}/>`,
    x,
    b,
    k,
    0,
    0,
    0,
  );
const pixelTower = (x: number, b: number, c: string) =>
  `<path d="M${x} ${b + 40}V${b - 300}Q${x} ${b - 310} ${x + 10} ${b - 310}H${x + 84}Q${x + 94} ${b - 310} ${x + 94} ${b - 300}V${b - 240}H${x + 76}V${b - 214}H${x + 94}V${b - 190}H${x + 62}V${b - 160}H${x + 80}V${b - 132}H${x + 94}V${b + 40}Z" fill="${c}" ${pen(4)}/>${windows(x + 12, b - 290, 58, 54, 22, 26, "#fff")}${windows(x + 12, b - 120, 74, 120, 22, 28, "#fff")}`;
const swing = (x: number, b: number, k: number) =>
  put(
    `<path d="M14 0L34 -210H50L42 0ZM138 0L130 -210H146L166 0Z" fill="${C.coral}" ${pen(5)}/><path d="M12 -210H168V-228H12Z" fill="${C.coral}" ${pen(5)}/><path d="M22 -228Q18 -250 4 -256Q44 -258 60 -240Q90 -276 120 -240Q136 -258 176 -256Q162 -250 158 -228Z" fill="${C.coral}" ${pen(5)}/>`,
    x,
    b,
    k,
    0,
    0,
    0,
  );
const cloud = (x: number, y: number, k: number, cls: string) =>
  `<g class="cloud ${cls}"><path transform="translate(${x} ${y}) scale(${k})" d="M20 60Q-8 58 0 34Q8 18 30 24Q38 -4 70 2Q96 6 100 28Q126 20 134 42Q138 60 116 60Z" fill="#fff" ${pen(4 / k)}/></g>`;
const tree = (x: number, b: number, k: number, c = C.mint2) =>
  put(
    `<path d="M-6 0V-40H6V0Z" fill="${C.peach}" ${pen(4)}/><path d="M0 -118Q34 -116 36 -86Q50 -62 28 -46Q0 -32 -28 -46Q-50 -62 -36 -86Q-34 -116 0 -118Z" fill="${c}" ${pen(4)}/>`,
    x,
    b,
    k,
    0,
    0,
    0,
  );
const train = (y: number, k: number) =>
  `<g class="train">${[0, 1, 2].map((i) => `<g transform="translate(${i * 156 * k} ${y}) scale(${k})"><rect x="0" y="-50" width="150" height="50" rx="${i === 2 ? 18 : 9}" fill="#fff" ${pen(4.5)}/><path d="M3 -12H147" stroke="${C.deep}" stroke-width="8"/>${[14, 48, 82, 116].map((a) => `<rect x="${a}" y="-40" width="22" height="19" rx="4" fill="${C.sky2}" ${pen(3)}/>`).join("")}</g>`).join("")}</g>`;
/** The floor goes on this far under the drawing. It shows when the bars of a phone's browser hide and the screen grows. */
export const SPARE = 300;
const courtFloor = (W: number, H: number, hz: number, vx: number) => {
  const nb = H + 60,
    end = (nb + SPARE - hz - 26) / (nb - hz - 26), // the same lines, drawn further down
    y = (t: number) => hz + 26 + (nb - hz - 26) * t,
    half = (t: number) => W * (0.22 + 0.34 * t),
    P = (u: number, t: number) => [n1(vx + half(t) * u), n1(y(t))],
    ln = (a: [number, number], b: [number, number]) => `M${P(...a)}L${P(...b)}`,
    down = (u: number) => `L${P(u, 1)}L${P(u, end)}`;
  return `<path d="M-40 ${hz}H${W + 40}V${H + 80 + SPARE}H-40Z" fill="${C.sky2}" ${pen(5)}/><path d="${ln([-1, 0], [1, 0])}${down(1)}L${P(-1, end)}L${P(-1, 1)}Z" fill="${C.mint}" ${pen(5)}/><path class="wl" d="${ln([-0.93, 0.03], [0.93, 0.03])}${down(0.93)}M${P(0.93, 0.03)}${ln([-0.93, 0.03], [-0.93, 1])}L${P(-0.93, end)}${ln([-0.93, 0.22], [0.93, 0.22])}${ln([-0.52, 0.03], [-0.52, 1])}L${P(-0.52, end)}${ln([0.52, 0.03], [0.52, 1])}L${P(0.52, end)}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>`;
};
const netAt = (x0: number, x1: number, y0: number, h: number) => {
  let m = "";
  for (let x = x0 + 16; x < x1; x += 16) m += `M${x} ${y0 - h}V${y0 - h * 0.42}`;
  for (let y = y0 - h + 13; y < y0 - h * 0.42; y += 13) m += `M${x0} ${n1(y)}H${x1}`;
  return `<rect x="${x0}" y="${y0 - h}" width="${x1 - x0}" height="${n1(h * 0.58)}" fill="#fff" opacity=".45"/><path class="str" d="${m}" stroke="${C.ink}" stroke-width="1.600" opacity=".55" fill="none"/><rect x="${x0 - 4}" y="${y0 - h - 9}" width="${x1 - x0 + 8}" height="15" rx="5" fill="#fff" ${pen(4)}/>${[x0 - 8, x1].map((x) => `<rect x="${x}" y="${y0 - h - 20}" width="11" height="${h + 26}" rx="5" fill="${C.butter}" ${pen(4)}/>`).join("")}`;
};
const plainShuttle = (x: number, y: number, k: number, r: number) =>
  put(
    `<path d="M18 40L2 -30Q16 -40 30 -34Q44 -42 58 -34Q74 -40 86 -30L70 40Z" fill="#fff" ${pen(5)}/><path d="M30 -34L36 40M58 -34L52 40M10 4H78" fill="none" ${pen(3.5)}/><path d="M16 38H72V52A28 26 0 0 1 16 52Z" fill="${C.butter}" ${pen(5)}/>`,
    x,
    y,
    k,
    r,
    44,
    20,
  );
const plainRacket = (x: number, y: number, k: number, r: number, c = C.blue) =>
  put(
    `<path d="M47 150H59V300H47Z" fill="#fff" ${pen(5)}/><rect x="40" y="220" width="26" height="100" rx="12" fill="${C.peach}" ${pen(5)}/><ellipse cx="53" cy="80" rx="53" ry="72" fill="${c}" ${pen(5)}/><ellipse cx="53" cy="80" rx="41" ry="60" fill="#fff" ${pen(3.5)}/><path d="M24 40V120M39 24V136M53 20V140M67 24V136M82 40V120M16 54H90M12 72H94M12 90H94M17 108H89" fill="none" stroke="${C.ink}" stroke-width="2" opacity=".5"/>`,
    x,
    y,
    k,
    r,
    53,
    160,
  );
const warm = (t: string) => t.split(C.ink).join("#4A3634").split(C.coal).join("#55565C");
const pandaFace = () => {
  const eye = (x: number, s: number) =>
    `<ellipse cx="${x}" cy="138" rx="41" ry="32" transform="rotate(${s * -30} ${x} 138)" fill="${C.coal}"/><g class="blink"><circle cx="${x + s * 3}" cy="139" r="16" fill="#fff"/><circle cx="${x + s * 4}" cy="140" r="12.500" fill="${C.ink}"/><circle cx="${x + s * 4 + 4}" cy="135" r="4.500" fill="#fff"/><circle cx="${x + s * 4 - 4}" cy="145" r="2.200" fill="#fff"/></g>`;
  return `<circle cx="70" cy="46" r="35" fill="${C.coal}" ${pen(10)}/><circle cx="270" cy="46" r="35" fill="${C.coal}" ${pen(10)}/><path d="M170 14C250 14 306 66 308 134C310 196 254 224 170 224C86 224 30 196 32 134C34 66 90 14 170 14Z" fill="#fff" ${pen(10)}/>${eye(104, 1)}${eye(236, -1)}<ellipse cx="66" cy="178" rx="15" ry="9" fill="${C.pink}"/><ellipse cx="274" cy="178" rx="15" ry="9" fill="${C.pink}"/><path d="M156 158Q170 152 184 158Q182 169 170 171Q158 169 156 158Z" fill="${C.ink}" ${pen(4)}/><path d="M156 180Q163 189 170 180Q177 189 184 180M170 171V180" fill="none" ${pen(7)}/>`;
};
const pandaPal = () => {
  const arm = `<path d="M122 206C92 214 66 212 46 194C28 178 -4 186 -4 214C-4 248 56 276 122 262Z" fill="${C.coal}"/><path d="M112 209C88 213 66 212 46 194C28 178 -4 186 -4 214C-4 246 50 272 100 264" fill="none" ${pen(10)}/>`;
  return warm(`<g class="pal panda-pal"><path d="M170 178C240 178 286 232 286 288C286 338 240 352 170 352C100 352 54 338 54 288C54 232 100 178 170 178Z" fill="#fff" ${pen(10)}/><path d="M170 178C222 178 262 212 278 252Q170 284 62 252C78 212 118 178 170 178Z" fill="${C.coal}"/><path d="M170 178C240 178 286 232 286 288C286 338 240 352 170 352C100 352 54 338 54 288C54 232 100 178 170 178Z" fill="none" ${pen(10)}/>
<ellipse cx="106" cy="328" rx="40" ry="27" transform="rotate(-10 106 328)" fill="${C.coal}" ${pen(10)}/><ellipse cx="234" cy="328" rx="40" ry="27" transform="rotate(10 234 328)" fill="${C.coal}" ${pen(10)}/>
<g class="swing">${plainRacket(-50, -17, 0.85, -14)}${arm}</g><g class="hold">${plainShuttle(300, 132, 0.85, 12)}<g transform="translate(340 0) scale(-1 1)">${arm}</g></g>
${pandaFace()}</g>`);
};
/**
 * The tall drawing is for a screen held upright, the wide one for every other shape.
 * Keep everything close to the edges: Safari leaves the pencil lines out when the whole drawing, with what sticks out, is too large.
 */
export const scene = (phone: boolean) => {
  const W = phone ? 800 : 1600,
    H = phone ? 1500 : 900,
    hz = phone ? 1010 : 612,
    b = hz;
  const city = phone
    ? bld(-20, b, 110, 250, C.lilac) +
      bld(82, b, 92, 170, C.peach) +
      prang(176, b, 0.8) +
      pixelTower(330, b, C.sky2) +
      bld(424, b, 104, 190, C.pink) +
      swing(526, b, 0.62) +
      bld(640, b, 96, 290, C.mint) +
      bld(728, b, 110, 160, C.butter)
    : bld(-30, b, 130, 210, C.lilac) +
      bld(94, b, 100, 140, C.butter) +
      bld(196, b, 180, 176, C.sky2) +
      bld(382, b, 104, 150, C.pink) +
      bld(478, b, 90, 216, C.mint) +
      swing(576, b, 0.62) +
      prang(740, b, 0.6) +
      bld(880, b, 30, 60, C.pink) +
      bld(904, b, 96, 120, C.butter) +
      bld(1010, b, 118, 146, C.pink) +
      pixelTower(1140, b, C.sky2) +
      bld(1240, b, 76, 200, C.mint) +
      bld(1306, b, 130, 150, C.lilac) +
      bld(1430, b, 96, 226, C.peach) +
      bld(1518, b, 120, 160, C.butter);
  const vy = b - 46;
  let piers = "";
  for (let x = 40; x < W; x += phone ? 190 : 230)
    piers += `<path d="M${x} ${vy + 16}H${x + 30}V${b + 20}H${x}Z" fill="#fff" ${pen(4)}/>`;
  const rail = `<g>${train(vy - 8, phone ? 0.8 : 0.86)}${piers}<rect x="-20" y="${vy - 6}" width="${W + 40}" height="22" fill="#fff" ${pen(4)}/></g>`;
  const trees = (phone ? [30, 280, 470, 770] : [70, 360, 560, 880, 1240, 1500])
    .map((x, i) => tree(x, b + 12, 0.7, i % 2 ? C.mint2 : C.mint))
    .join("");
  const pals = phone
    ? `<g class="float">${plainShuttle(110, H - 715, 1.1, -58)}</g>${put(pandaPal(), 330, H - 580, 1)}`
    : `<g class="float">${plainShuttle(300, 500, 1.7, -58)}</g>${put(pandaPal(), 1020, 508, 1)}`;
  return `<svg class="scene" viewBox="0 0 ${W} ${H + SPARE}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect class="bg" width="${W}" height="${H + SPARE}" fill="${C.sky}"/>${phone ? `<circle cx="650" cy="180" r="62" fill="${C.butter}" ${pen(5)}/>` : `<circle cx="1390" cy="150" r="62" fill="${C.butter}" ${pen(5)}/>`}${phone ? cloud(60, 200, 1, "c1") + cloud(470, 640, 0.9, "c2") : cloud(110, 130, 1.2, "c1") + cloud(1262, 232, 0.7, "c2") + cloud(330, 330, 0.7, "c2")}${city}${rail}${trees}${courtFloor(W, H, hz, W / 2)}${phone ? netAt(178, 622, 1133, 128) : netAt(352, 1248, 698, 112)}<ellipse cx="${phone ? 500 : 1190}" cy="${phone ? H - 230 : H - 42}" rx="136" ry="12" fill="${C.ink}" opacity=".16"/><ellipse cx="${phone ? 160 : 318}" cy="${phone ? H - 28 : H - 18}" rx="0" ry="0" fill="${C.ink}" opacity=".16"/>${pals}</svg>`;
};
