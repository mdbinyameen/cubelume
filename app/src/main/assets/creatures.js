// Every creature, name, stat and picture is generated here. Nothing is downloaded.
// Never change the seeds or the id order: saved collections store ids.
const REGIONS = ["Dawnmeadow", "Cinderpeak", "Coral Shelf", "Thornwild", "Frostreach", "Stormspire", "Duskmire", "Glasscoast", "Skyhold"];
// Each element is strong against two others and resists the elements it beats.
const BEATS = {
  ember: ["moss", "frost"],
  tide: ["ember", "stone"],
  moss: ["tide", "stone"],
  volt: ["tide", "gale"],
  frost: ["moss", "gale"],
  stone: ["ember", "volt"],
  gale: ["toxin", "volt"],
  toxin: ["lumen", "shade"],
  lumen: ["shade", "toxin"],
  shade: ["lumen", "frost"],
};
const HUES = { ember: 14, tide: 208, moss: 112, volt: 47, frost: 188, stone: 32, gale: 164, toxin: 292, lumen: 52, shade: 256 };
const PARTS = {
  plan: ["Prowler", "Strider", "Flier", "Coiler", "Drifter", "Skitterer", "Golem", "Swimmer"],
  ears: ["None", "Points", "Long ears", "Horns", "Antennae", "Crest", "Crown"],
  tail: ["None", "Stub", "Whip", "Flame", "Fan"],
  back: ["None", "Spikes", "Shell", "Wings", "Crystals"],
  mark: ["Plain", "Stripes", "Spots", "Belly", "Mask"],
  eyes: ["Dots", "Wide", "Sleepy", "Visor"],
};
const ROLES = {
  Balanced: [70, 70, 70, 70, 70, 70],
  Striker: [60, 100, 55, 95, 50, 60],
  Guardian: [95, 60, 95, 50, 85, 35],
  Swift: [55, 80, 50, 80, 50, 105],
};
function seeded(n) {
  let a = Math.imul(n + 7, 2654435761);
  return (max) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % max;
  };
}
function hex(h, s, l) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return "#" + f(0) + f(8) + f(4);
}
const LUMES = (() => {
  const elements = Object.keys(BEATS), used = new Set(), out = [];
  const heads = "Br Cr Dr Fl Gl Gr Kl Kr Pl Qu Sk Sn Str Th Tr Tw Vr W Y Z B D F G H J K L M N P R S T V".split(" ");
  const mids = "am ob un ez il ock umb arn ev ix ol ud ark eb iv osk uz ang erb olt".split(" ");
  const ends = [["let", "on", "arch"], ["kin", "or", "aroth"], ["bit", "ash", "ador"], ["pip", "ux", "orax"], ["y", "en", "enthor"], ["oo", "ane", "anox"]];
  for (let id = 1; id <= 1025; id++) {
    const family = Math.floor((id - 1) / 3), stage = (id - 1) % 3;
    const f = seeded(family), own = seeded(id + 5000);
    let stem = heads[f(heads.length)] + mids[f(mids.length)];
    if (stage === 0) {
      while (used.has(stem) || /^([KFD]ock|Sniv|Dil|Gang|Strang|Jud|Fang|Fud|Pud|Dam|Kam)/.test(stem)) stem = heads[f(heads.length)] + mids[f(mids.length)];
      used.add(stem);
    } else stem = out[id - 1 - stage].stem;
    const g = seeded(family + 9000);
    const suffix = ends[g(ends.length)][stage];
    const first = elements[g(10)], second = elements[g(10)];
    const types = first === second || (stage === 0 && g(2)) ? [first] : [first, second];
    const hue = HUES[first] + g(26) - 13, other = first === second ? hue + 150 : HUES[second];
    const gray = first === "stone" || first === "shade";
    const art = {
      plan: g(8), ears: g(7), tail: g(5), back: g(5), mark: g(5), eyes: g(4), size: stage,
      colors: [hex(hue, gray ? 26 : 66, first === "shade" ? 40 : 57), hex(other, 48, 32), hex(other + 12, 88, 74)],
    };
    if (!stage) art.back = 0;
    if (stage === 2) {
      // Final forms gain a new crest, wings or crystals, and richer colors.
      art.ears = art.ears === 6 ? 3 : 6;
      art.back = art.back === 3 ? 4 : 3;
      art.mark = art.mark || 3;
      art.colors = [hex(hue - 16, gray ? 40 : 78, first === "shade" ? 34 : 49), hex(other + 24, 62, 26), hex(other + 40, 95, 70)];
    }
    const weights = Array.from({ length: 6 }, () => 6 + f(9)), sum = weights.reduce((a, b) => a + b);
    const budget = [310, 410, 515][stage] + own(30);
    out.push({
      id, stem, stage, types, art,
      name: stem + suffix,
      stats: weights.map((w) => Math.round((w / sum) * budget)),
    });
  }
  return out;
})();
// Builds a model as cubes. x is width around 8, y is height, z faces the viewer.
function cubes(art) {
  const v = new Map(), [A, B, C] = art.colors, s = art.size, dark = "#17162a", mid = 8;
  const at = (x, y, z) => x + y * 32 + z * 1024;
  const put = (x, y, z, c) => { if (x >= 0 && x < 17 && y >= 0 && y < 20 && z >= 0 && z < 17) v.set(at(x, y, z), c); };
  function box(x, y, z, w, h, d, c, round) {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let k = 0; k < d; k++) {
      const edge = (i === 0 || i === w - 1) + (j === 0 || j === h - 1) + (k === 0 || k === d - 1);
      if (!round || edge < 2) put(x + i, y + j, z + k, c);
    }
  }
  const pair = (dx, y, z, w, h, d, c) => { box(mid + dx, y, z, w, h, d, c); box(mid - dx - w + 1, y, z, w, h, d, c); };
  const blob = (w, y, z, h, d, c = A) => box(mid - (w - 1) / 2, y, z, w, h, d, c, true);
  const big = s > 0 ? 1 : 0, huge = s > 1 ? 1 : 0;
  let body, head; // [width, y, z, height, depth]
  switch (art.plan) {
    case 0:
      body = [7, 2, 3, 5 + big, 8 + huge]; head = [7, 5 + big, 9, 6 + huge, 6];
      pair(2, 0, 4, 2, 3, 2, B); pair(2, 0, 9, 2, 3, 2, B); break;
    case 1:
      body = [7, 2 + big, 5, 6, 5]; head = [7 + 2 * huge, 7 + big, 4, 6, 7];
      pair(1, 0, 5, 2, 3 + big, 4, B); pair(4, 4 + big, 6, 2, 3, 2, B); break;
    case 2:
      body = [7, 2, 4, 7 + big, 7]; head = [7, 7 + big, 5, 5, 6];
      pair(1, 0, 6, 1, 3, 1, C); pair(4, 4, 5, 1 + big, 4 + huge, 5, B); box(7, 8 + big, 11, 3, 1, 2, C); break;
    case 3:
      body = [9 + 2 * huge, 0, 2, 4, 10]; head = [7, 7 + big, 7, 6, 6];
      blob(7, 3, 4, 3, 7, B); blob(5, 5, 6, 4 + big, 5); break;
    case 4:
      body = [9, 5, 4, 7 + big, 8]; head = body;
      for (let i = -1; i < 2; i++) box(mid + i * 3 - (i > 0 ? 1 : 0), 1 + Math.abs(i), 6, 1 + Math.abs(i), 5, 2, i ? B : C); break;
    case 5:
      body = [11, 2, 3, 5 + big, 8]; head = body;
      for (const z of [4, 7]) pair(6, 0, z, 1 + big, 3, 1, B);
      pair(6, 3, 10, 2, 3, 3, C); break;
    case 6:
      body = [9, 3, 4, 7 + big, 7]; head = [5 + 2 * big, 9 + big, 6, 5, 5];
      pair(2, 0, 5, 3, 3, 5, B); pair(5, 2, 5, 3, 7 + big, 4, B); break;
    default:
      body = [7, 3, 1, 7 + big, 12 + huge]; head = [7, 3, 7 + huge, 7 + big, 6];
      pair(4, 4, 6, 2 + big, 1, 4, C); box(8, 9 + big, 3, 1, 3, 6, B);
  }
  blob(...body);
  if (head !== body) blob(...head);
  const [bw, by, bz, bh, bd] = body, [hw, hy, hz, hh, hd] = head;
  const top = hy + hh, face = hz + hd - 1, side = (hw - 1) / 2, roof = by + bh;
  if (art.mark) for (const [k, c] of v) {
    const x = k % 32, y = (k >> 5) % 32, z = k >> 10;
    if (c !== A) continue;
    if ((art.mark === 1 && z % 3 === 1 && y > by + 1) || (art.mark === 2 && (x * 7 + y * 5 + z * 3) % 11 === 0) ||
      (art.mark === 3 && y < by + 3 && Math.abs(x - mid) < 3) || (art.mark === 4 && y > top - 4 && z > hz + 1)) v.set(k, art.mark === 3 ? C : B);
  }
  const ear = 2 + big;
  if (art.ears === 1) for (let i = 0; i < ear; i++) pair(side - 1, top - 1 + i, hz + 2, i < ear - 1 ? 2 : 1, 1, 2, i ? A : B);
  if (art.ears === 2) { pair(side - 1, top - 1, hz + 2, 2, 4 + big, 1, A); pair(side - 1, top, hz + 3, 1, 2 + big, 1, C); }
  if (art.ears === 3) { pair(side, top - 2, hz + 2, 2, 2, 2, C); pair(side + 1, top, hz + 2, 1, 2 + big, 1, C); }
  if (art.ears === 4) { pair(1, top, hz + 3, 1, 3, 1, B); pair(1, top + 3, hz + 3, 2, 1, 1, C); }
  if (art.ears === 5) for (let i = 0; i < 5; i++) box(mid, top - 1, hz + i, 1, 2 + (i % 2) + big, 1, C);
  if (art.ears === 6) for (let i = -2; i <= 2; i++) box(mid + i, top, face - 1, 1, 1 + ((i + 2) % 2 ? 0 : 1 + big), 1, C);
  const ty = by + 2;
  if (art.tail === 1) box(7, ty, bz - 2, 3, 2, 2, C);
  if (art.tail === 2) for (let i = 0; i < 4 + big; i++) box(mid, ty + i, Math.max(0, bz - 1 - (i > 2 ? 2 : i)), 1, 2, 1, i > 2 ? C : A);
  if (art.tail === 3) { box(8, ty, bz - 1, 1, 2, 1, B); box(7, ty + 2, Math.max(0, bz - 2), 3, 3 + big, 2, C); box(8, ty + 5 + big, Math.max(0, bz - 2), 1, 2, 1, C); }
  if (art.tail === 4) for (let i = -3 - big; i <= 3 + big; i++) box(mid + i, ty, bz - 1, 1, 6 + big - Math.abs(i), 1, i % 2 ? B : C);
  if (art.back === 1) for (let z = bz + 1; z < hz + 2; z += 2) box(mid, roof - 1, z, 1, 3 + huge, 1, C);
  if (art.back === 2) box(mid - (bw - 1) / 2, roof - 2, bz, bw, 3, Math.max(3, bd - 3), B, true);
  if (art.back === 3) for (let i = 0; i < 4 + huge; i++) pair((bw - 1) / 2 + i, roof - 2 + i, bz + 1, 1, 3, 3 - (i > 2 ? 1 : 0), i % 2 ? C : B);
  if (art.back === 4) { pair(1, roof - 1, bz + 1, 1, 4, 1, C); box(8, roof - 1, bz + 3, 1, 5, 1, "#ffffff"); pair(2, roof - 1, bz + 4, 1, 3, 1, C); }
  const ey = hy + Math.floor(hh / 2), gap = Math.max(1, side - 1);
  if (art.eyes === 3) { box(mid - gap, ey, face, gap * 2 + 1, 2, 1, dark); pair(gap, ey + 1, face, 1, 1, 1, C); }
  else {
    pair(gap, ey, face, 1, art.eyes === 2 ? 1 : 2, 1, dark);
    if (art.eyes === 1) { pair(gap - 1 || 1, ey, face, 1, 2, 1, dark); pair(gap, ey + 1, face, 1, 1, 1, "#ffffff"); }
    if (!art.eyes) pair(gap, ey + 1, face, 1, 1, 1, "#ffffff");
  }
  if (art.plan !== 2) box(mid, ey - 2, face, 1, 1, 1, dark);
  for (const [k, c] of Object.entries(art.paint || {})) {
    const [x, y] = k.split(",").map(Number);
    for (let z = 16; z >= 0; z--) if (v.has(at(x, y, z))) { v.set(at(x, y, z), c); break; }
  }
  return v;
}
const shades = new Map();
function shade(color, k) {
  const key = color + k;
  if (!shades.has(key)) shades.set(key, "#" + color.slice(1).match(/../g).map((c) => Math.max(0, Math.min(255, Math.round(parseInt(c, 16) * k))).toString(16).padStart(2, "0")).join(""));
  return shades.get(key);
}
// Paints far cubes first and skips hidden faces.
function drawLume(canvas, art) {
  const v = cubes(art), c = canvas.getContext("2d"), list = [...v].sort((a, b) => a[0] - b[0]);
  let x0 = 99, x1 = -99, y0 = 99, y1 = -99;
  const place = (k) => { const x = k % 32, y = (k >> 5) % 32, z = k >> 10; return [x * 0.92 - z * 0.5, x * 0.2 + z * 0.34 - y, x, y, z]; };
  for (const [k] of list) { const [x, y] = place(k); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = Math.min(canvas.width / (x1 - x0 + 2.2), canvas.height / (y1 - y0 + 2.4));
  const ox = (canvas.width - (x1 - x0 + 0.42) * s) / 2 - x0 * s, oy = canvas.height - (y1 + 0.9) * s;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.lineWidth = 0.7;
  const face = (color, ...p) => {
    c.fillStyle = c.strokeStyle = color;
    c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.lineTo(p[4], p[5]); c.lineTo(p[6], p[7]); c.closePath(); c.fill(); c.stroke();
  };
  for (const [k, color] of list) {
    const [px, py, x, y, z] = place(k), X = ox + px * s, Y = oy + py * s;
    const ax = 0.92 * s, ay = 0.2 * s, bx = -0.5 * s, bY = 0.34 * s, n = 0.02 * ((x * 5 + y * 3 + z * 7) % 4);
    if (!v.has(k + 32)) face(shade(color, 1.16 + n), X, Y - s, X + ax, Y + ay - s, X + ax + bx, Y + ay + bY - s, X + bx, Y + bY - s);
    if (!v.has(k + 1024)) face(shade(color, 0.92 + n), X + bx, Y + bY - s, X + ax + bx, Y + ay + bY - s, X + ax + bx, Y + ay + bY, X + bx, Y + bY);
    if (!v.has(k + 1)) face(shade(color, 0.64 + n), X + ax, Y + ay - s, X + ax + bx, Y + ay + bY - s, X + ax + bx, Y + ay + bY, X + ax, Y + ay);
  }
}
if (typeof module !== "undefined") module.exports = { LUMES, BEATS, REGIONS, PARTS, ROLES, HUES, cubes };
