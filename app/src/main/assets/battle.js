"use strict";
// Draws a battle from the events rules.js returns. It never decides an outcome.
const SKILLS = {
  ember: ["Cinder Jab", "Meteor Toss", "Sunfall", "rain"],
  tide: ["Splash Cut", "Rolling Swell", "Moonwake", "wave"],
  moss: ["Bark Bash", "Thorn Rise", "Elder Bloom", "spikes"],
  volt: ["Spark Kick", "Sky Fork", "Stormcrown", "bolt"],
  frost: ["Ice Nip", "Shard Rain", "White Silence", "rain"],
  stone: ["Pebble Punch", "Boulder Drop", "Mountain's Word", "rain"],
  gale: ["Wing Cut", "Cyclone", "Skybreaker", "vortex"],
  toxin: ["Acid Flick", "Venom Tide", "Black Lotus", "wave"],
  lumen: ["Ray Tap", "Prism Lance", "Dawnbreak", "bolt"],
  shade: ["Dusk Claw", "Void Pull", "Last Eclipse", "vortex"],
};
// Sky top, sky glow, ridge and ground. Picked by opponent so places vary.
const PLACES = [["#231942", "#ff9e7a", "#8a4f7d", "#4b3b63"], ["#0d1b3e", "#5fc9e8", "#2f6690", "#274060"], ["#12343b", "#ffe29a", "#3f8f6b", "#2f5d50"], ["#3a1c4a", "#ff8fb1", "#7a4b94", "#54407a"]];
const LEARNED = {
  ember: { quick: "Spark Volley", drain: "Soulfire", break: "Meltdown", heavy: "Volcano Drop" },
  tide: { quick: "Rapid Current", drain: "Healing Tide", break: "Undertow", heavy: "Abyss Crash" },
  moss: { quick: "Seed Burst", drain: "Root Feast", break: "Vine Crush", heavy: "Forest Wrath" },
  volt: { quick: "Static Chain", drain: "Power Siphon", break: "Overload", heavy: "Thunder Pillar" },
  frost: { quick: "Hail Flurry", drain: "Cold Harvest", break: "Brittle Touch", heavy: "Glacier Fall" },
  stone: { quick: "Gravel Storm", drain: "Earth Pulse", break: "Fault Line", heavy: "Titan Slab" },
  gale: { quick: "Swift Draft", drain: "Breath Thief", break: "Razor Wind", heavy: "Storm Eye" },
  toxin: { quick: "Needle Mist", drain: "Leech Bloom", break: "Corrosion", heavy: "Plague Wave" },
  lumen: { quick: "Glint Barrage", drain: "Halo Mend", break: "Blinding Ray", heavy: "Solar Pillar" },
  shade: { quick: "Phantom Rush", drain: "Night Feast", break: "Dread Grip", heavy: "Abyssal Star" },
};
const moveName = (move, el, style = "base") => move === "skill" && style !== "base" ? LEARNED[el][style] : SKILLS[el][{ strike: 0, skill: 1, burst: 2 }[move]];
const skillOf = (f) => f.skill || { el: f.types.at(-1), style: "base" };
let audio;
function sound(kind) {
  if (!load("sound", true) || typeof AudioContext === "undefined") return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume();
  // [wave, start Hz, end Hz, seconds, volume]
  const [wave, from, to, time, volume] = {
    tap: ["triangle", 520, 700, 0.07, 0.06], hit: ["square", 210, 60, 0.16, 0.1], skill: ["sawtooth", 180, 760, 0.34, 0.06],
    burst: ["sawtooth", 70, 980, 0.7, 0.09], boom: ["square", 130, 28, 0.6, 0.15], guard: ["sine", 420, 640, 0.22, 0.1],
    win: ["triangle", 440, 1320, 0.6, 0.12], lose: ["triangle", 330, 90, 0.7, 0.12],
  }[kind];
  const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
  osc.type = wave;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + time);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + time);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + time);
}
function battleScene(canvas, sides, me = 0, onEvent = () => {}) {
  const c = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bits = [], tweens = new Set(), labels = [], shapes = [];
  let W = 0, H = 0, backdrop, last = 0, clock = 0, shake = 0, flash = 0, dim = 0, cut = null, zoom = 1, focus = [0, 0], stop = 0;
  const actors = sides.map((side, i) => {
    const art = lume(side.id)?.art, sprite = document.createElement("canvas"), white = document.createElement("canvas");
    sprite.width = sprite.height = white.width = white.height = 360;
    const colors = art ? art.colors : ["#888888", "#555555", "#cccccc"];
    if (art) drawLume(sprite, art);
    const w = white.getContext("2d");
    w.drawImage(sprite, 0, 0);
    w.globalCompositeOperation = "source-in";
    w.fillStyle = "#fff";
    w.fillRect(0, 0, 360, 360);
    return { sprite, white, colors, mine: i === me, dx: 0, dy: 0, hit: 0, squash: 0, alpha: 1, shield: 0, aura: null, seed: i * 2, boss: side.boss };
  });
  const tint = (el) => TYPES[el][0], light = (el) => TYPES[el][2];
  const home = (a) => (a.mine ? [W * (W > 700 ? 0.3 : 0.27), H * 0.66] : [W * (W > 700 ? 0.7 : 0.72), H * 0.45]);
  const size = (a) => Math.min(W * 0.46, H * 0.32) * (a.mine ? 1.12 : 0.92) * (a.boss ? 1.3 : 1);
  const center = (a) => { const [x, y] = home(a); return [x + a.dx, y + a.dy - size(a) * 0.42]; };
  function resize() {
    const ratio = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    // The backdrop never moves, so it is painted once per size.
    backdrop = document.createElement("canvas");
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const b = backdrop.getContext("2d"), r = seeded(sides[1 - me].id), [night, glow, ridge, ground] = PLACES[sides[1 - me].id % PLACES.length];
    b.scale(ratio, ratio);
    const sky = b.createLinearGradient(0, 0, 0, H * 0.6);
    sky.addColorStop(0, night);
    sky.addColorStop(0.45, ridge);
    sky.addColorStop(0.75, glow);
    b.fillStyle = sky;
    b.fillRect(0, 0, W, H);
    const u = Math.max(8, Math.round(W / 60));
    b.fillStyle = "#fff8d8";
    b.fillRect(W * 0.5 - u * 3, H * 0.13, u * 6, u * 6);
    b.fillRect(W * 0.5 - u * 4, H * 0.13 + u, u * 8, u * 4);
    for (let layer = 0; layer < 3; layer++) {
      let height = 4 + r(5);
      for (let x = 0; x < W; x += u) {
        if (!r(2)) height = Math.max(2, Math.min(13, height + r(3) - 1));
        const y = H * (0.36 + layer * 0.045) - height * u * 0.7;
        b.fillStyle = shade(ridge, 0.95 - layer * 0.17);
        b.fillRect(x, y, u + 1, H);
        b.fillStyle = shade(ridge, 1.25 - layer * 0.17);
        b.fillRect(x, y, u + 1, u / 2);
      }
    }
    for (let y = H * 0.4, row = 0; y < H; row++) {
      const h = u * (0.6 + row * 0.16), w = h * 2.4;
      for (let x = -w * (row % 2 ? 0.5 : 0); x < W; x += w) {
        b.fillStyle = shade(ground, 0.9 + r(16) / 100 + (row % 2 ? 0.08 : 0));
        b.fillRect(x, y, w + 1, h + 1);
        b.fillStyle = "#ffffff12";
        b.fillRect(x, y, w, 2);
      }
      y += h;
    }
  }
  function tween(ms, step, ease = (t) => t) {
    return new Promise((done) => tweens.add({ t: 0, ms, step, ease, done }));
  }
  const wait = (ms) => tween(ms, () => {});
  const out = (t) => 1 - (1 - t) ** 3, into = (t) => t * t * t;
  function burst(x, y, n, colors, power = 5, up = 2) {
    if (calm) n = Math.ceil(n / 4);
    for (let i = 0; i < n && bits.length < 500; i++) {
      const a = Math.random() * 6.3, v = Math.random() * power + 1;
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, s: 3 + Math.random() * 8, life: 1, fade: 0.014 + Math.random() * 0.02, g: 0.16, color: colors[i % colors.length], spin: Math.random() * 3 });
    }
  }
  function cube(x, y, s, color, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = color;
    c.fillRect(-s / 2, -s / 2, s, s);
    c.fillStyle = "#ffffff66";
    c.fillRect(-s / 2, -s / 2, s, s * 0.28);
    c.fillStyle = "#0000002e";
    c.fillRect(s * 0.2, -s / 2, s * 0.3, s);
    c.restore();
  }
  function actor(a, now) {
    const [x, y] = home(a), s = size(a), bob = calm ? 0 : Math.sin(now / 420 + a.seed) * 0.018;
    c.save();
    c.translate(x + a.dx, y);
    c.fillStyle = "#0000004d";
    c.beginPath();
    c.ellipse(0, 0, s * 0.36 * Math.max(0.1, 1 + a.dy / 500), s * 0.09, 0, 0, 7);
    c.fill();
    if (a.aura) {
      c.strokeStyle = tint(a.aura);
      c.lineWidth = 3;
      c.setLineDash([10, 9]);
      c.lineDashOffset = now / 30;
      c.beginPath();
      c.ellipse(0, 0, s * 0.43, s * 0.12, 0, 0, 7);
      c.stroke();
      c.setLineDash([]);
    }
    c.translate(0, a.dy + s * 0.04);
    if (a.mine) c.scale(-1, 1);
    c.scale(1 + a.squash - bob, 1 - a.squash + bob);
    c.globalAlpha = a.alpha;
    c.drawImage(a.sprite, -s / 2, -s, s, s);
    if (a.hit > 0) { c.globalAlpha = Math.min(1, a.hit) * a.alpha; c.drawImage(a.white, -s / 2, -s, s, s); }
    c.restore();
    if (a.shield > 0) {
      const [px, py] = center(a);
      c.save();
      c.globalAlpha = a.shield * 0.75;
      c.strokeStyle = "#bff3ff";
      c.fillStyle = "#8fe3ff38";
      c.lineWidth = 4;
      c.beginPath();
      for (let i = 0; i < 6; i++) c.lineTo(px + Math.cos(i * 1.047 + 0.52) * s * 0.55, py + Math.sin(i * 1.047 + 0.52) * s * 0.55);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
  }
  function frame(time) {
    if (!canvas.isConnected) return;
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    const real = Math.min(50, time - (last || time)), step = real * load("fast", 1);
    last = time;
    if (stop > 0) stop -= step;
    else {
      clock += step;
      for (const t of tweens) {
        t.t = Math.min(1, t.t + step / t.ms);
        t.step(t.ease(t.t));
        if (t.t === 1) { tweens.delete(t); t.done(); }
      }
      const k = step / 16.7;
      for (let i = bits.length; i--; ) {
        const p = bits[i];
        p.x += p.vx * k; p.y += p.vy * k; p.vy += p.g * k; p.life -= p.fade * k; p.spin += 0.1 * k;
        if (p.life <= 0) bits.splice(i, 1);
      }
      for (let i = labels.length; i--; ) if ((labels[i].t += step / 1000) > 1) labels.splice(i, 1);
      shake *= 0.9 ** k; flash *= 0.86 ** k;
      for (const a of actors) { a.hit *= 0.86 ** k; a.squash *= 0.86 ** k; }
    }
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    c.save();
    if (!calm) c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    c.translate(focus[0], focus[1]); c.scale(zoom, zoom); c.translate(-focus[0], -focus[1]);
    c.drawImage(backdrop, 0, 0, W, H);
    if (dim) { c.fillStyle = `rgba(8,6,28,${dim})`; c.fillRect(-W, -H, W * 3, H * 3); }
    for (const a of [...actors].sort((a) => (a.mine ? 1 : -1))) actor(a, clock);
    for (const draw of shapes) draw();
    for (const p of bits) { c.globalAlpha = Math.min(1, p.life * 2); cube(p.x, p.y, p.s, p.color, p.spin); }
    c.globalAlpha = 1;
    c.textAlign = "center";
    for (const l of labels) {
      const pop = l.t < 0.12 ? 1.7 - l.t * 6 : 1;
      c.globalAlpha = Math.min(1, (1 - l.t) * 3);
      c.font = `800 ${l.size * pop}px League, system-ui, sans-serif`;
      c.lineWidth = 6; c.lineJoin = "round"; c.strokeStyle = "#14122b"; c.fillStyle = l.color;
      c.strokeText(l.text, l.x, l.y - l.t * 46); c.fillText(l.text, l.x, l.y - l.t * 46);
    }
    c.globalAlpha = 1;
    c.restore();
    if (cut) cutIn();
    if (flash > 0.02) { c.fillStyle = `rgba(255,255,255,${calm ? 0 : Math.min(0.55, flash)})`; c.fillRect(0, 0, W, H); }
    requestAnimationFrame(frame);
  }
  // The burst portrait slides across on a slanted band.
  function cutIn() {
    const { a, el, name, t } = cut, y = H * 0.42, h = Math.min(210, H * 0.27), grow = Math.min(1, t * 5) * Math.min(1, (1 - t) * 6), dir = a.mine ? 1 : -1;
    c.save();
    c.beginPath();
    c.moveTo(0, y - (h / 2) * grow + 22 * dir); c.lineTo(W, y - (h / 2) * grow - 22 * dir);
    c.lineTo(W, y + (h / 2) * grow - 22 * dir); c.lineTo(0, y + (h / 2) * grow + 22 * dir);
    c.closePath();
    c.clip();
    const g = c.createLinearGradient(0, 0, W, 0);
    g.addColorStop(a.mine ? 0 : 1, TYPES[el][1]); g.addColorStop(a.mine ? 1 : 0, tint(el));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#ffffff30";
    for (let i = 0; i < 22; i++) c.fillRect(((i * 173 + t * 2600 * dir) % (W + 300) + W + 300) % (W + 300) - 200, y - h / 2 + ((i * 47) % h), 60 + (i * 31) % 150, 3);
    const s = h * 1.7, slide = (1 - out(Math.min(1, t * 3))) * -W * 0.6 * dir + t * 34 * dir;
    c.save();
    c.translate(W * (a.mine ? 0.27 : 0.73) + slide, y + h * 1.12);
    if (a.mine) c.scale(-1, 1);
    c.drawImage(a.sprite, -s / 2, -s, s, s);
    c.restore();
    c.textAlign = a.mine ? "right" : "left";
    c.font = `800 ${Math.min(58, W / 9)}px League, system-ui, sans-serif`;
    c.fillStyle = "#fff"; c.strokeStyle = "#14122b"; c.lineWidth = 8; c.lineJoin = "round";
    const x = (a.mine ? W - 22 : 22) - slide;
    c.strokeText(name, x, y + 16); c.fillText(name, x, y + 16);
    c.restore();
  }
  function shape(draw, ms) {
    let t = 0;
    const run = () => draw(t);
    shapes.push(run);
    return tween(ms, (v) => (t = v)).then(() => shapes.splice(shapes.indexOf(run), 1));
  }
  async function rain(foe, el, n) {
    const [x, y] = center(foe);
    await Promise.all(Array.from({ length: n }, async (_, i) => {
      await wait(i * 70 + 1);
      const tx = x + (Math.random() - 0.5) * size(foe) * 0.8, ty = y + size(foe) * 0.25, sx = tx + (foe.mine ? 1 : -1) * W * 0.35, s = 16 + Math.random() * 18;
      await shape((t) => { for (let j = 0; j < 5; j++) { const q = Math.max(0, t - j * 0.05); cube(sx + (tx - sx) * q, -40 + (ty + 40) * q, s * (1 - j * 0.16), j ? tint(el) : light(el), t * 9); } }, 330);
      burst(tx, ty, 12, [tint(el), light(el), TYPES[el][1]], 6);
      shake = Math.max(shake, 9);
    }));
  }
  async function bolt(foe, el, n) {
    const [x, y] = center(foe);
    for (let i = 0; i < n; i++) {
      const tx = x + (Math.random() - 0.5) * size(foe) * 0.5;
      const points = Array.from({ length: 11 }, (_, j) => [tx + (el === "volt" && j < 10 ? (Math.random() - 0.5) * 80 : 0), (j / 10) * (y + size(foe) * 0.35)]);
      flash = Math.max(flash, 0.22); shake = 12;
      burst(tx, y + size(foe) * 0.3, 14, [tint(el), "#ffffff", light(el)], 7);
      await shape((t) => {
        c.lineJoin = "round";
        for (const [w, color] of [[el === "volt" ? 26 : 74, tint(el) + "88"], [el === "volt" ? 10 : 34, light(el)], [el === "volt" ? 4 : 12, "#ffffff"]]) {
          c.strokeStyle = color; c.lineWidth = w * (1 - t); c.beginPath(); for (const p of points) c.lineTo(...p); c.stroke();
        }
      }, el === "volt" ? 170 : 260);
    }
  }
  async function wave(a, foe, el, n) {
    const [x0, y0] = home(a), [x1, y1] = home(foe);
    await shape((t) => {
      for (let i = 0; i < 9 + n; i++) {
        const q = t * 1.15 - i * 0.025, x = x0 + (x1 - x0) * q, y = y0 + (y1 - y0) * q;
        for (let j = 0; j < 5; j++) { const s = 15 + n; cube(x + (i % 3) * s - s, y - j * s * Math.sin(Math.min(1, Math.max(0, q)) * 3) - ((i * 7) % 11), s, j > 3 ? "#ffffff" : j > 2 ? light(el) : tint(el)); }
      }
    }, 620);
    burst(...center(foe), 34, [tint(el), light(el), "#ffffff"], 8, 4);
  }
  async function spikes(a, foe, el, n) {
    const [x0, y0] = home(a), [x1, y1] = home(foe);
    await shape((t) => {
      for (let i = 1; i <= 7 + n; i++) {
        const q = i / (7 + n), rise = Math.max(0, Math.min(1, t * 2.6 - q * 1.3)) * Math.min(1, (1 - t) * 5);
        for (let j = 0; j < 4 + q * 4; j++) cube(x0 + (x1 - x0) * q + (j % 2 ? 5 : -5), y0 + (y1 - y0) * q - j * 15 * rise, (18 - j * 1.6) * rise, j % 3 ? tint(el) : light(el));
      }
    }, 680);
    burst(...center(foe), 30, [tint(el), light(el), TYPES[el][1]], 7, 4);
  }
  function vortex(foe, el, n) {
    const [x, y] = center(foe), r = size(foe) * 0.62;
    return shape((t) => {
      for (let i = 0; i < 34 + n * 4; i++) {
        const q = i / 34, angle = t * 15 + i * 0.75, spread = r * (0.3 + (q % 1) * 0.7) * Math.sin(t * 3.1);
        cube(x + Math.cos(angle) * spread, y + r * 0.6 - (q % 1) * r * 1.5 + Math.sin(angle) * 12, 8 + (i % 4) * 4, i % 3 ? tint(el) : light(el), angle);
      }
    }, 780);
  }
  function element(a, foe, el, n) {
    const kind = SKILLS[el][3];
    return kind === "rain" ? rain(foe, el, n) : kind === "bolt" ? bolt(foe, el, Math.ceil(n / 2)) : kind === "wave" ? wave(a, foe, el, n) : kind === "spikes" ? spikes(a, foe, el, n) : vortex(foe, el, n);
  }
  function charge(a, el, ms) {
    const [x, y] = center(a), r = size(a);
    return shape((t) => { for (let i = 0; i < 20; i++) { const d = r * (1 - ((t * 1.6 + i / 20) % 1)), k = i * 2.4 + t * 3; cube(x + Math.cos(k) * d, y + Math.sin(k) * d * 0.8, 9, i % 2 ? tint(el) : light(el), k); } }, ms);
  }
  function impact(e, a, foe) {
    const [x, y] = center(foe), heavy = e.move === "burst";
    foe.hit = 1.3; foe.squash = heavy ? 0.3 : 0.16;
    foe.aura = e.fusion ? null : e.el;
    shake = heavy ? 30 : e.crit || e.fusion ? 18 : 10;
    stop = calm ? 0 : heavy ? 130 : 60;
    burst(x, y, heavy ? 80 : 22, [tint(e.el), light(e.el), "#ffffff"], heavy ? 12 : 6);
    labels.push({ x, y: y - size(foe) * 0.3, text: String(e.dmg), size: heavy ? 62 : e.crit ? 50 : 38, color: e.crit ? "#ffe45c" : light(e.el), t: 0 });
    const words = [e.crit && "CRITICAL", e.fusion && "FUSION!", e.eff > 1 && "STRONG HIT", e.eff < 1 && "RESISTED"].filter(Boolean).join(" · ");
    if (words) labels.push({ x: Math.min(W - 80, Math.max(80, x)), y: y - size(foe) * 0.3 - (heavy ? 58 : 42), text: words, size: 21, color: e.fusion ? "#ffb3f5" : "#ffffff", t: -0.1 });
    sound(heavy ? "boom" : "hit");
    onEvent(e);
    const push = (foe.mine ? -1 : 1) * (heavy ? 40 : 18);
    return tween(240, (t) => (foe.dx = push * Math.sin(t * 3.14)));
  }
  async function play(e) {
    const a = actors[e.by], foe = actors[1 - e.by], dir = a.mine ? 1 : -1;
    if (e.move === "guard") {
      sound("guard");
      onEvent(e);
      return tween(420, (t) => (a.shield = Math.min(1, t * 4)));
    }
    const [x0, y0] = home(a), [x1, y1] = home(foe), name = moveName(e.move, e.el, e.style);
    if (e.move === "strike") {
      await tween(150, (t) => (a.dx = -22 * dir * t), out);
      const reach = [(x1 - x0) * 0.72, (y1 - y0) * 0.72];
      await tween(150, (t) => { a.dx = -22 * dir + (reach[0] + 22 * dir) * t; a.dy = reach[1] * t - Math.sin(t * 3.14) * 36; }, into);
      const [x, y] = center(foe), r = size(foe) * 0.5;
      shape((t) => { c.lineCap = "round"; for (let i = 0; i < 3; i++) { c.strokeStyle = i ? tint(e.el) : "#ffffff"; c.lineWidth = (14 - i * 3) * (1 - t); c.beginPath(); c.arc(x - dir * 20, y, r + i * 11, -1.3 + t * 1.6 + (a.mine ? 0 : 3.14), 0.4 + t * 1.6 + (a.mine ? 0 : 3.14)); c.stroke(); } }, 260);
      await impact(e, a, foe);
      await tween(230, (t) => { a.dx = reach[0] * (1 - t); a.dy = reach[1] * (1 - t); }, out);
    } else if (e.move === "skill") {
      sound("skill");
      labels.push({ x: W / 2, y: H * 0.24, text: name, size: 32, color: light(e.el), t: -0.2 });
      tween(300, (t) => (dim = 0.35 * t));
      await Promise.all([charge(a, e.el, 430), tween(430, (t) => (a.dy = -18 * Math.sin(t * 3.14)))]);
      if (e.style === "heavy" && !calm) flash = 0.35;
      await element(a, foe, e.el, { quick: 9, heavy: 14 }[e.style] || 6);
      await impact(e, a, foe);
      if (e.heal) {
        const [sx, sy] = center(foe), [tx, ty] = center(a);
        await shape((t) => { for (let i = 0; i < 16; i++) { const q = Math.max(0, Math.min(1, t * 1.6 - i * 0.035)); cube(sx + (tx - sx) * q, sy + (ty - sy) * q - Math.sin(q * 3.14) * (30 + (i % 5) * 16), 10, i % 2 ? "#8dffa8" : light(e.el), q * 8); } }, 520);
        labels.push({ x: tx, y: ty - size(a) * 0.3, text: "+" + e.heal, size: 38, color: "#8dffa8", t: 0 });
      }
      if (e.style === "break") {
        const [x, y] = center(foe);
        burst(x, y, 26, ["#dfe6f5", "#8d98b5", "#ffffff"], 8, 3);
        labels.push({ x: Math.min(W - 80, Math.max(80, x)), y: y + 12, text: "ARMOR DOWN", size: 24, color: "#cfe0ff", t: -0.1 });
      }
      await tween(160, (t) => (dim = 0.35 * (1 - t)));
    } else {
      sound("burst");
      focus = center(a);
      tween(420, (t) => { dim = 0.72 * t; if (!calm) zoom = 1 + 0.35 * t; }, out);
      await charge(a, e.el, 480);
      if (!calm) { cut = { a, el: e.el, name, t: 0 }; await tween(1150, (t) => (cut.t = t)); cut = null; }
      else labels.push({ x: W / 2, y: H * 0.24, text: name, size: 32, color: light(e.el), t: -0.2 });
      focus = center(foe);
      flash = 0.5;
      await tween(180, (t) => { if (!calm) zoom = 1.35 - 0.2 * t; });
      await Promise.all([element(a, foe, e.el, 12), wait(250).then(() => element(a, foe, e.el, 8))]);
      flash = 0.55;
      const [x, y] = center(foe);
      shape((t) => { for (let i = 0; i < 3; i++) { c.strokeStyle = i ? tint(e.el) : "#ffffff"; c.lineWidth = 20 * (1 - t); c.beginPath(); c.ellipse(x, y, W * 0.7 * t * (1 - i * 0.2), W * 0.42 * t * (1 - i * 0.2), 0, 0, 7); c.stroke(); } }, 600);
      await impact(e, a, foe);
      await tween(320, (t) => { dim = 0.72 * (1 - t); if (!calm) zoom = 1.15 - 0.15 * t; });
    }
    actors.forEach((v) => (v.shield = 0));
    if (e.hp[1 - e.by] <= 0) {
      const [x, y] = center(foe);
      sound("boom");
      for (let i = 0; i < 4; i++) burst(x + (Math.random() - 0.5) * size(foe) * 0.5, y + (Math.random() - 0.5) * size(foe) * 0.6, 34, foe.colors, 8, 4);
      shake = 20;
      await tween(300, (t) => (foe.alpha = 1 - t));
      await wait(500);
    } else await wait(120);
  }
  resize();
  requestAnimationFrame(frame);
  return {
    async play(events) { for (const e of events) await play(e); },
    enter: () => Promise.all(actors.map((a) => tween(520, (t) => { a.dy = -H * 0.5 * (1 - t); if (t === 1) { a.squash = 0.25; shake = 10; burst(...home(a), 16, a.colors, 4); } }, into))),
    aura(i, el) { actors[i].aura = el; },
  };
}

let scene = null, sceneBusy = false, auto = false;
const MOVES = [["strike", "Strike"], ["skill", "Skill"], ["guard", "Guard"], ["burst", "Burst"]];
function fightView() {
  const replay = screen === "replay", sides = replay ? result.sides : player.fight.sides, me = replay ? 1 : 0;
  const bar = (i) => {
    const f = sides[i];
    return `<div class="fighter ${i === me ? "ours" : "theirs"}" id="side${i}"><b>${esc(f.name)}</b><span>Lv ${f.level}</span><div class="hp"><i style="width:${(f.hp / f.max) * 100}%"></i></div><small><output>${f.hp}</output> / ${f.max} · ${f.types.map((t) => TYPES[t][4] + " " + cap(t)).join(" ")}</small></div>`;
  };
  const f = sides[me];
  return `<section class="stage"><canvas id="scene" role="img" aria-label="${esc(sides[me].name)} battles ${esc(sides[1 - me].name)}"></canvas>
<div class="stageTop"><button data-cmd="${replay ? "endReplay" : "flee"}">${replay ? "Skip" : "Give up"}</button><b>${player.fight?.tower && !replay ? "Sky Tower · Floor " + player.fight.tower : replay ? "Online battle" : "Arena battle"}</b><button data-cmd="speed" aria-label="Animation speed">${load("fast", 1)}×</button><button data-cmd="sound" aria-label="Sound" aria-pressed="${load("sound", true)}">${load("sound", true) ? "Sound on" : "Sound off"}</button></div>
${bar(1 - me)}${bar(me)}<p id="call" class="srOnly" role="status"></p>
${replay ? "" : `<div class="moves">${MOVES.map(([key, label]) => `<button data-cmd="act" data-val="${key}" class="move ${key}" style="--el:${TYPES[key === "skill" ? skillOf(f).el : f.types[0]][0]}"><b>${label}</b><small></small></button>`).join("")}<button data-cmd="auto" class="auto" aria-pressed="${auto}">Auto</button></div>`}</section>`;
}
function fightControls() {
  const f = player.fight?.sides[0];
  if (!f) return;
  for (const [key] of MOVES) {
    const b = document.querySelector(`.move.${key}`);
    if (!b) return;
    const skill = skillOf(f), el = key === "skill" ? skill.el : f.types[0];
    b.disabled = sceneBusy || (key === "skill" && f.wait > 0) || (key === "burst" && f.energy < 100);
    b.querySelector("small").textContent = key === "guard" ? "+35 energy" : key === "burst" && f.energy < 100 ? f.energy + "% energy" : key === "skill" && f.wait ? "Ready in " + f.wait : moveName(key, el, skill.style);
    if (key === "burst") b.style.setProperty("--charge", f.energy + "%");
  }
}
function showEvent(e, sides) {
  sides.forEach((f, i) => {
    const box = get("side" + i);
    if (!box) return;
    box.querySelector(".hp i").style.width = (e.hp[i] / f.max) * 100 + "%";
    box.querySelector("output").textContent = e.hp[i];
  });
  if (get("call")) get("call").textContent = sides[e.by].name + (e.move === "guard" ? " guards" : ` uses ${moveName(e.move, e.el, e.style)} for ${e.dmg}`);
}
async function mountFight() {
  const replay = screen === "replay", outcome = result, sides = replay ? result.sides : player.fight.sides;
  if (!replay && player.fight.tower && player.fight.tower % 5 === 0) sides[1].boss = true;
  const canvas = get("scene");
  const mine = (scene = battleScene(canvas, sides, replay ? 1 : 0, (e) => showEvent(e, sides)));
  sides.forEach((f, i) => mine.aura(i, f.aura));
  sceneBusy = true;
  fightControls();
  await mine.enter();
  if (replay) {
    await mine.play(outcome.events);
    if (canvas.isConnected && scene === mine) endFight(outcome);
    return;
  }
  sceneBusy = false;
  fightControls();
  if (auto) autoMove();
}
function autoMove() {
  const f = player.fight?.sides[0];
  if (!f || !auto || sceneBusy || screen !== "fight") return;
  move({ op: "act", move: f.energy >= 100 ? "burst" : f.wait ? "strike" : "skill" });
}
function endFight(outcome) {
  sound(player.history[0]?.startsWith("Defeat") || outcome.won === false ? "lose" : "win");
  result = outcome;
  screen = "reward";
  renderPlay();
  window.scrollTo(0, 0);
}
async function showRound(outcome) {
  const canvas = get("scene"), mine = scene;
  if (!canvas) return;
  sceneBusy = true;
  fightControls();
  await mine.play(outcome.events);
  if (!canvas.isConnected || scene !== mine) return;
  sceneBusy = false;
  if (outcome.done) return endFight(outcome);
  fightControls();
  autoMove();
}

// The old form dissolves into light, then the new form drops out of it.
async function mountEvolution() {
  const canvas = get("evolving"), c = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ratio = Math.min(2, devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight, s = Math.min(W * 0.8, H * 0.5);
  canvas.width = W * ratio; canvas.height = H * ratio;
  const forms = [result.from, result.card].map((id) => {
    const make = () => Object.assign(document.createElement("canvas"), { width: 460, height: 460 });
    const color = make(), white = make(), w = white.getContext("2d"), { art } = byId.get(id);
    drawLume(color, art);
    w.drawImage(color, 0, 0);
    w.globalCompositeOperation = "source-in"; w.fillStyle = "#fff"; w.fillRect(0, 0, 460, 460);
    return { color, white, colors: art.colors };
  });
  const el = TYPES[byId.get(result.card).types[0]], length = calm ? 1 : 4200, began = performance.now();
  const done = () => { const box = document.querySelector(".evolved"); if (box) { box.hidden = false; box.querySelector("button").focus(); } };
  let boomed = false;
  sound("skill");
  (function frame(now) {
    if (!canvas.isConnected) return;
    const t = Math.min(1, Math.max(0, now - began) / length), swap = t > 0.62, form = forms[+swap], glow = swap ? Math.max(0, 1 - (t - 0.62) * 5) : Math.min(1, t * 2.2);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const g = c.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.45, H * 0.7);
    g.addColorStop(0, el[0]); g.addColorStop(0.6, el[1]); g.addColorStop(1, "#141433");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H * 0.45);
    c.fillStyle = "#ffffff1c";
    for (let i = 0; i < 12; i++) { c.rotate(0.5236); c.save(); c.rotate(calm ? 0 : now / 4000); c.beginPath(); c.moveTo(0, 0); c.lineTo(H, -H * 0.06); c.lineTo(H, H * 0.06); c.fill(); c.restore(); }
    const pulse = swap ? 1 + Math.max(0, 0.35 - (t - 0.62) * 2) : 1 + Math.sin(t * t * 90) * 0.07 * t;
    c.scale(pulse, pulse);
    c.drawImage(form.color, -s / 2, -s / 2, s, s);
    c.globalAlpha = glow; c.drawImage(form.white, -s / 2, -s / 2, s, s); c.globalAlpha = 1;
    c.restore();
    for (let i = 0; i < 70; i++) {
      const spin = i * 2.4 + t * 11, far = swap ? (t - 0.62) * W * 3.2 * (0.4 + (i % 7) / 7) : s * (0.95 - ((t * 2.4 + i / 70) % 1) * 0.75), size = 6 + (i % 5) * 3;
      if (!swap && t < 0.08) break;
      c.save(); c.globalAlpha = swap ? Math.max(0, 1 - (t - 0.62) * 3) : 0.9; c.translate(W / 2 + Math.cos(spin) * far, H * 0.45 + Math.sin(spin) * far * 0.8); c.rotate(spin);
      c.fillStyle = form.colors[i % 3]; c.fillRect(-size / 2, -size / 2, size, size); c.fillStyle = "#ffffff70"; c.fillRect(-size / 2, -size / 2, size, size * 0.3); c.restore();
    }
    if (swap && !boomed) { boomed = true; sound("boom"); }
    if (t < 1) return requestAnimationFrame(frame);
    sound("win");
    done();
  })(began);
}
