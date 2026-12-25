"use strict";
// Lets players build their own creature. Designs stay on the player's save.
const blank = () => ({ name: "", types: ["ember"], role: "Balanced", art: { plan: 0, ears: 1, tail: 3, back: 0, mark: 3, eyes: 0, size: 1, colors: ["#ff8a5c", "#7a2f3a", "#ffe08a"], paint: {} } });
let draft = blank();
draft.learn = [];
const extraSkills = () => draft.types.flatMap((el) => Object.keys(Arena.STYLES).filter((k) => k !== "base").map((k) => el + ":" + k));
const draftCost = () => Arena.FEE + draft.learn.reduce((n, k) => n + Arena.STYLES[k.split(":")[1]].cost, 0);
function skillPicker() {
  return extraSkills().map((key) => {
    const [el, style] = key.split(":"), info = Arena.STYLES[style];
    return `<label class="pickSkill" style="--ic:${TYPES[el][0]}"><input type="checkbox" value="${key}" ${draft.learn.includes(key) ? "checked" : ""}><span><b>${moveName("skill", el, style)}</b><small>${info.text}</small></span><em>${info.cost} pts</em></label>`;
  }).join("");
}
function judgedView() {
  const p = lume(result.made), most = { Parts: 24, Paint: 26, Contrast: 30, Element: 20 };
  const tips = { Parts: "Add a head, tail, back and pattern part.", Paint: "Paint at least 24 blocks.", Contrast: "Choose three colors that differ more.", Element: "Match the main color to the first element." };
  const weak = Object.keys(most).sort((a, b) => result.marks[a] / most[a] - result.marks[b] / most[b])[0];
  return `<div class="game-question judged"><h2>CPU judge</h2>${portrait(p)}<h1>${p.score}<small> / 100</small></h1><p><b>${p.tier}</b>${p.tier === "Classic" ? "" : " · battle stats +" + (p.tier === "Gold" ? 5 : 10) + "%"}</p>
${Object.entries(result.marks).map(([k, n]) => `<label>${k} ${n} / ${most[k]}<progress max="${most[k]}" value="${n}"></progress></label>`).join("")}
<p>${p.score === 100 ? "A perfect score!" : "Tip: " + tips[weak]}</p><h3>${result.prize ? "Judge prize +" + result.prize + " pts" : "Today’s judge prize is already claimed"}</h3>
${btn("Open in Skill Dojo", "dojo", p.id)}${btn("My index", "index")}${btn("Battle", "offer", "battle")}</div>`;
}
function workshop() {
  const list = player.custom || [];
  const choose = (key, label, names, value) => `<label>${label}<select class="select" data-part="${key}">${names.map((n, i) => `<option value="${i}" ${i === value ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
  const kinds = Object.keys(BEATS);
  return `<h2>Creature workshop</h2><p class="fine">Entry costs ${Arena.FEE} pts plus any skills you add. The CPU judge scores your creature out of 100 and pays 2 pts per mark, once a day. 60 earns Gold and 85 earns Premium. ${list.length} / 12 made.</p>
<div class="studioGrid maker"><section><canvas id="model" width="560" height="560" role="img" aria-label="Your creature"></canvas>
<div class="makerRow">${btn("Surprise me", "surprise")}${btn("Clear paint", "unpaint")}</div>
<label>Name<input class="input" id="lumeName" maxlength="16" placeholder="2–16 letters or digits" autocomplete="off" value="${esc(draft.name)}"></label>
<p>You have ${player.points} pts.</p>${btn("Enter · " + draftCost() + " pts", "craft", "", list.length >= 12 || player.points < draftCost())}</section>
<section><div class="partGrid">${Object.entries(PARTS).map(([k, names]) => choose(k, { plan: "Body", ears: "Head", tail: "Tail", back: "Back", mark: "Pattern", eyes: "Eyes" }[k], names, draft.art[k])).join("")}
${choose("first", "Element", kinds.map(cap), kinds.indexOf(draft.types[0]))}${choose("second", "Second element", ["None", ...kinds.map(cap)], draft.types[1] ? kinds.indexOf(draft.types[1]) + 1 : 0)}
${choose("role", "Battle role", Object.keys(ROLES), Object.keys(ROLES).indexOf(draft.role))}</div>
<div class="makerRow">${["Main", "Second", "Accent"].map((n, i) => `<label class="swatch">${n}<input type="color" data-color="${i}" value="${draft.art.colors[i]}"></label>`).join("")}</div>
<h3>Add skills</h3><p class="fine">Optional. No level needed when added here.</p><div id="skillPicks">${skillPicker()}</div>
<h3>Paint blocks</h3><p class="fine">Pick a color, then tap or drag on the front view.</p>
<label class="swatch">Brush<input type="color" id="blockInk" value="#ffffff"></label><canvas id="blocks" width="340" height="400" aria-label="Front view for painting"></canvas></section></div>
${list.length ? `<h2>Your creatures</h2><div class="index-grid">${list.map((l) => `<div class="index-card" style="--ic:${TYPES[l.types[0]][0]}">${picture(l, true)}<div class="card-label">${esc(l.name)}</div><div class="small-types">${l.types.join(" · ")} · Lv ${Arena.level(player, l.id)} · Judge ${l.score}</div>${btn("Remove", "scrap", l.id)}</div>`).join("")}</div>` : ""}`;
}
function mountWorkshop() {
  const model = get("model"), blocks = get("blocks"), b = blocks.getContext("2d");
  function show() {
    drawLume(model, draft.art);
    b.clearRect(0, 0, 340, 400);
    const front = new Map();
    for (const [k, color] of cubes(draft.art)) {
      const cell = k % 1024, z = k >> 10;
      if (!front.has(cell) || front.get(cell)[0] < z) front.set(cell, [z, color]);
    }
    for (const [cell, [, color]] of front) {
      b.fillStyle = color;
      b.fillRect((cell % 32) * 20 + 1, (19 - (cell >> 5)) * 20 + 1, 18, 18);
    }
  }
  function dab(e) {
    const r = blocks.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * 17), y = 19 - Math.floor(((e.clientY - r.top) / r.height) * 20);
    if (x < 0 || x > 16 || y < 0 || y > 19) return;
    draft.art.paint[x + "," + y] = get("blockInk").value;
    show();
  }
  blocks.onpointerdown = (e) => { blocks.setPointerCapture(e.pointerId); dab(e); };
  blocks.onpointermove = (e) => { if (blocks.hasPointerCapture(e.pointerId)) dab(e); };
  function price() {
    const b = document.querySelector('[data-cmd="craft"]');
    b.textContent = "Enter · " + draftCost() + " pts";
    b.disabled = player.custom.length >= 12 || player.points < draftCost();
  }
  get("skillPicks").onchange = () => {
    draft.learn = Array.from(document.querySelectorAll("#skillPicks :checked"), (b) => b.value);
    price();
  };
  get("lumeName").oninput = (e) => (draft.name = e.target.value.trim());
  for (const s of document.querySelectorAll("[data-part]")) s.onchange = () => {
    const v = +s.value, kinds = Object.keys(BEATS), key = s.dataset.part;
    if (key === "first") draft.types = [kinds[v], draft.types[1]].filter((t, i, all) => t && all.indexOf(t) === i);
    else if (key === "second") draft.types = [draft.types[0], kinds[v - 1]].filter((t, i, all) => t && all.indexOf(t) === i);
    else if (key === "role") draft.role = Object.keys(ROLES)[v];
    else draft.art[key] = v;
    if (key === "first" || key === "second") {
      draft.learn = draft.learn.filter((k) => extraSkills().includes(k));
      get("skillPicks").innerHTML = skillPicker();
      price();
    }
    if (key === "first" || key === "second") document.querySelector('[data-part="second"]').value = draft.types[1] ? kinds.indexOf(draft.types[1]) + 1 : 0;
    show();
  };
  for (const s of document.querySelectorAll("[data-color]")) s.oninput = () => { draft.art.colors[s.dataset.color] = s.value; show(); };
  show();
}
function surprise() {
  const any = (n) => Math.floor(Math.random() * n), hue = any(360);
  for (const [k, names] of Object.entries(PARTS)) draft.art[k] = any(names.length);
  draft.art.colors = [hex(hue, 70, 58), hex(hue + 120 + any(120), 50, 32), hex(hue + any(360), 88, 74)];
  draft.art.paint = {};
}
