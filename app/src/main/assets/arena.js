// Set this to the hosted HTTPS service for static or Android releases.
const endpoint = "./arena";
const locals = load("profiles", []);
if (!locals.length) locals.push(Arena.create("Rookie", [...collected]));
locals.forEach(Arena.upgrade);
// Edition 2 replaced every creature. Old quizzes, offers and logs name the previous ones.
if (load("edition", 1) < 2) {
  for (const p of locals) {
    delete p.quiz;
    delete p.cpu;
    delete p.tradeOffer;
    p.history = [];
  }
  save("profiles", locals);
  save("edition", 2);
}
let localIndex = load("active", 0),
  player = locals[localIndex] || locals[0];
let tradeMode = false;
let token = "",
  peers = [],
  invites = [],
  busy = false,
  screen = "",
  result = null,
  opponent = "",
  disconnected = false;
const hosted = !(endpoint === "./arena" && ["appassets.androidplatform.net", "mdbinyameen.github.io"].includes(location.hostname));
const profileKey = () => (token ? "online." : "local.") + player.name;
function refresh() {
  collected = new Set(Object.keys(player.cards).map(Number));
  favorites = new Set(
    load(
      "stars." + profileKey(),
      !token && localIndex === 0 ? load("favorites", []) : [],
    ),
  );
  if (!token) {
    save("profiles", locals);
    save("active", localIndex);
  }
}
function local(i) {
  token = "";
  peers = [];
  invites = [];
  disconnected = false;
  player = locals[(localIndex = i)];
  refresh();
  panel("");
}
const btn = (label, cmd, value = "", disabled = false) =>
  `<button class="chip" data-cmd="${cmd}" data-val="${esc(value)}" ${disabled ? "disabled" : ""}>${esc(label)}</button>`;
const lookup = get("lookup"),
  term = get("term");
function clearLookup() {
  term.value = "";
  get("suggest").innerHTML = "";
}
document.addEventListener("pointerdown", e => {
  if (!lookup.contains(e.target)) clearLookup();
});
lookup.addEventListener("focusout", e => {
  if (e.relatedTarget && !lookup.contains(e.relatedTarget)) clearLookup();
});
term.oninput = () => {
  const q = term.value.trim().toLowerCase().replace(/^#/, "");
  const matches = q
    ? LUMES.filter(
        (p) => p.name.toLowerCase().includes(q) || p.id === Number(q),
      ).slice(0, 8)
    : [];
  get("suggest").innerHTML =
    matches
      .map(
        (p) =>
          `<button data-hit="${p.id}">${picture(p, true)}${num(p.id)} · ${esc(p.name)}</button>`,
      )
      .join("") || (q ? "No matches" : "");
};
lookup.onclick = (e) => {
  const hit = e.target.closest("[data-hit]");
  if (hit) {
    clearLookup();
    term.blur();
    go(+hit.dataset.hit, { reset: true });
  }
};
term.onkeydown = (e) => {
  if (e.key === "Escape") { clearLookup(); term.blur(); }
  if (e.key === "Enter") get("suggest").querySelector("button")?.click();
};
async function move(m, key = token) {
  if (busy) return;
  busy = true;
  try {
    if (key || m.op === "join") {
      if (!hosted)
        throw Error("Online server not configured for this build");
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + key,
        },
        body: JSON.stringify(m),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.headers.get("content-type")?.includes("application/json"))
        throw Error("Online service unavailable. Use offline play.");
      const data = await response.json();
      if (data.error) throw Error(data.error);
      if (m.op === "leave") return;
      if (m.op === "accept" || m.op === "dismiss")
        get("toast").classList.remove("show");
      const signingIn = !token;
      const changed =
        signingIn ||
        disconnected ||
        JSON.stringify([player, peers, invites]) !==
          JSON.stringify([data.s, data.peers, data.invites]);
      disconnected = false;
      if (
        !signingIn &&
        data.invites.some(
          (v) => v.to === player.name && !invites.some((i) => i.key === v.key),
        )
      )
        toast("New invitation · Open online battles or trades");
      player = Arena.upgrade(data.s);
      token = data.token;
      peers = data.peers;
      invites = data.invites;
      if (m.op === "join")
        save("accounts", [
          ...load("accounts", []),
          { name: player.name, key: token },
        ]);
      if (m.op === "sync" && !signingIn) {
        if (changed) {
          refresh();
          if (
            page === "play" &&
            ["", "lobby", "profiles", "shop"].includes(screen) &&
            !get("trainer")?.matches(":focus")
          )
            renderPlay();
          else if (page === "collection") renderCollection();
        }
        return;
      }
      result = data.result;
    } else result = Arena.play(player, m);
    refresh();
    if (m.op === "ascend") { if (get("sheet").open) get("sheet").close(); page = "play"; dojoId = result.card; screen = "evolve"; get("main").dataset.page = "play"; return renderPlay(); }
    if (page !== "play") return;
    if (m.op === "act") return void showRound(result);
    if (["answer", "ask"].includes(m.op)) screen = "quiz";
    else if (m.op === "offer") screen = "cpu";
    else if (["invite", "dismiss"].includes(m.op)) screen = "lobby";
    else if (m.op === "join" || m.op === "sync") screen = "lobby";
    else if (m.op === "buy") screen = "sealed";
    else if (["battle", "tower"].includes(m.op)) screen = "fight";
    else if (m.op === "craft") screen = "judged";
    else if (m.op === "scrap") screen = "workshop";
    else if (["learn", "equip"].includes(m.op)) screen = "dojo";
    else if (result?.events && m.op === "accept") screen = "replay";
    else screen = result ? "reward" : "";
    if (["reward", "sealed", "quiz", "cpu"].includes(screen))
      window.scrollTo(0, 0);
    renderPlay();
  } catch (e) {
    if (m.op === "sync" && token) {
      disconnected = true;
      if (get("presence")) get("presence").textContent = "Reconnecting…";
    } else toast(e.message);
  } finally {
    busy = false;
    if (m.op === "leave") local(localIndex);
  }
}
function panel(name) {
  screen = name;
  result = null;
  renderPlay();
  window.scrollTo(0, 0);
}
function selector(cards, id, classic = false, made = []) {
  const options = Object.keys(cards).filter(
    (k) => !classic || cards[k] === "Classic",
  );
  return `<select class="select" aria-label="${id === "mine" ? "Your card" : "Requested card"}" id="${id}">${options.map((k) => `<option value="${k}">${esc(byId.get(+k).name)} · ${cards[k]}</option>`).join("")}${made.map((c) => `<option value="${c.id}">★ ${esc(c.name)} · Creation ${c.score}</option>`).join("")}</select>`;
}
function portrait(id) {
  const p = typeof id === "object" ? id : lume(id);
  return `<figure style="--color:${TYPES[p.types[0]][0]}">${picture(p)}<figcaption>${esc(p.name)}</figcaption></figure>`;
}
function quiz() {
  const q = result || player.quiz;
  if (!q) return hub();
  return `<div class="game-question"><div class="pair">${portrait(q.id)}${q.other ? portrait(q.other) : ""}</div><h3>${q.other ? "Which has higher " + STATS[q.stat] + "?" : q.kind === "type" ? "What is its main element?" : "Which region is its home?"}</h3>Streak ${player.streak} · Best ${player.best}</div><div class="answer-grid">${q.choices.map((c) => `<button class="answer ${result ? (c === q.correct ? "correct" : c === q.answer ? "wrong" : "") : ""}" data-cmd="answer" data-val="${esc(c)}" ${result ? "disabled" : ""}>${esc(cap(c))}${result && q.other ? " · " + byId.get(c === byId.get(q.id).name ? q.id : q.other).stats[q.stat] : ""}</button>`).join("")}</div>${result ? `<h3>${q.answer === q.correct ? "Correct! +10 points" : "Wrong −" + (q.cost ?? 0) + " pts · Answer · " + esc(cap(q.correct))}</h3>${btn("Next question", "ask", q.kind)}` : ""}`;
}
function glyph(name) {
  const shapes = {
    battle:
      "M3 3l5 1 12 13-3 3L4 8zM14 20l6-6M17 17l4 4M14 7l3-3 4-1-1 5-3 3M8 14l-5 6m1-6 6 6",
    trade: "M3 8h17l-5-5m6 13H4l5 5",
    lobby: "M2 12q10-11 20 0M6 16q6-7 12 0M11 20h2M2 6q10-7 20 0",
    shop: "M5 7h14l2 14H3L5 7zm4 2V6a3 3 0 0 1 6 0v3",
    paint: "M4 14L16 2l6 6L10 20l-8 2zM13 5l6 6M4 14l6 6",
    index: "M4 3h16v18H4zM8 3v18m4-13h4m-4 4h4",
    type: "M14 2L4 14h7l-1 8 10-12h-7z",
    stat: "M4 21V11h3v10zM11 21V3h3v18zM18 21V7h3v14z",
    generation: "M12 5q-5-3-10-1v15q5-2 10 1 5-3 10-1V4q-5-2-10 1v15",
    day: "M3 6h18v15H3zM7 3v5m10-5v5M3 11h18m-13 4 3 3 5-5",
    profile: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0Z",
    next: "M9 5l7 7-7 7",
    tower: "M6 21V9l6-6 6 6v12zM10 21v-5h4v5M9 11h6",
    make: "M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",
    coin: "M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v8",
  };
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`;
}
function hub() {
  const claimed = player.daily >= Math.floor(Date.now() / 86400000);
  const remaining = 5 - (player.wins % 5);
  const line = (icon, label, note, cmd, val) =>
    `<button class="entry" data-cmd="${cmd}" data-val="${val}">${glyph(icon)}<strong>${label}</strong><small>${note}</small>${glyph("next")}</button>`;
  return `<section class="vistaGame">
<canvas width="480" height="156" id="terrain" aria-hidden="true"></canvas>
<div><h1>Battle for ${player.wins % 10 >= 5 ? "Premium" : "Gold"}</h1>
<div class="pips">${Array.from({ length: 5 }, (_, i) => `<i class="${i < player.wins % 5 ? "won" : ""}"></i>`).join("")}</div>
<p>${collected.size === LUMES.length ? "Index complete" : remaining + " more " + (remaining === 1 ? "win" : "wins") + " to unlock a rare card"}</p>
<button class="fight" data-cmd="${player.fight ? "panel" : "offer"}" data-val="${player.fight ? "fight" : "battle"}">${glyph("battle")} ${player.fight ? "Resume battle" : "Battle CPU"} ${glyph("next")}</button></div></section>
<div class="daily">${glyph("day")}<strong>Daily check-in</strong><small>${claimed ? "Next reset at 00:00 UTC" : "Once a day"}</small><button data-cmd="checkin" ${claimed ? "disabled" : ""}>${claimed ? "Claimed +5" : "Claim 5 pts"}</button></div>
${questBoard()}
<div class="menuBoard"><section><h2>Trainer desk</h2>
${line("tower", "Sky Tower", "Floor " + player.tower, player.fight ? "panel" : "offer", player.fight ? "fight" : "tower")}
${line("make", "Creature workshop", player.custom.length + " / 12 made", "panel", "workshop")}
${line("type", "Skill Dojo", Object.keys(player.cards).some((k) => Arena.evolution(player, +k).why === "") ? "Ready to evolve!" : "Skills and evolution", "dojo", "")}
${line("index", "My index", collected.size + " / 1,025", "index", "")}
${line("shop", "Card shop", "From 150 pts", "panel", "shop")}
${line("trade", "Trade with CPU", "−5 pts", "offer", "trade")}
${hosted ? line("trade", "Trade with trainers", token ? peers.length + " online" : "Connect", "online", "trade") + line("lobby", "Online battles", token ? peers.length + " online" : "Connect", "online", "battle") : ""}</section>
<section><h2>Mini games</h2>
${line("type", "Element trial", "+10 pts", "ask", "type")}
${line("stat", "Stat duel", "+10 pts", "ask", "stat")}
${line("generation", "Region quiz", "+10 pts", "ask", "region")}
${line("paint", "Color Studio", "Free play", "panel", "paint")}
</section></div>
<p class="fine">Quiz +10 / −5 · Battle +25 / −10 · Trade −5 · Pass on CPU offer −2. Points stop at zero.</p>
${!player.played && !player.wins ? `<section class="welcome"><h2>Your first pack</h2><p>You have ${collected.size} cards. Earn 150 points to open a Classic pack.</p>${btn("Start Element trial", "ask", "type")}</section>` : ""}
${player.history.length ? '<section class="recap"><h2>Trainer log</h2>' + player.history.map((t) => "<p>" + esc(t) + "</p>").join("") + "</section>" : ""}`;
}
function questBoard() {
  const state = Arena.quests(player);
  return `<section class="quests"><h2>Daily quests</h2>${Arena.QUESTS.map((q) => {
    const n = Math.min(q.need, state.count[q.key] || 0), claimed = state.done.includes(q.key);
    return `<div><span>${q.text}<progress max="${q.need}" value="${n}"></progress></span>${btn(claimed ? "Claimed" : n >= q.need ? "Claim " + q.prize : n + " / " + q.need, "quest", q.key, claimed || n < q.need)}</div>`;
  }).join("")}</section>`;
}
let dojoId = 0;
function evolveCard(id) {
  const { next, need, why } = Arena.evolution(player, id);
  if (!next) return "";
  return `<div class="evolve">${picture(byId.get(id), true)}<span aria-hidden="true">➜</span>${picture(next, true)}<div><b>Evolve into ${esc(next.name)}</b><small>Level ${need} and 100 pts. Keeps level and skills.</small>${btn(why || "Evolve now", "ascend", id, !!why)}</div></div>`;
}
function evolveView() {
  const from = byId.get(result.from), to = byId.get(result.card);
  return `<section class="stage"><canvas id="evolving" role="img" aria-label="${esc(from.name)} evolves into ${esc(to.name)}"></canvas><div class="evolved" hidden role="status"><h1>${esc(to.name)}</h1><p>${esc(from.name)} evolved! Total stats ${total(from)} to ${total(to)}.</p>${btn("Continue", "dojo", to.id)}</div></section>`;
}
function dojo() {
  const team = [...player.custom, ...Object.keys(player.cards).map((k) => byId.get(+k))].sort((a, b) => Arena.level(player, b.id) - Arena.level(player, a.id));
  const p = team.find((c) => c.id === dojoId) || team[0];
  dojoId = p.id;
  const lv = Arena.level(player, p.id), { all, known, use } = Arena.skillsOf(player, p.id);
  return `<h2>Skill Dojo</h2><p class="fine">Win battles to level up, then spend points on skills. Each creature takes one skill into battle.</p>
<label>Creature<select class="select" id="student">${team.map((c) => `<option value="${c.id}" ${c.id === p.id ? "selected" : ""}>${esc(c.name)} · Lv ${Arena.level(player, c.id)}</option>`).join("")}</select></label>
<div class="game-question">${portrait(p.id)}${typeRow(p)}<p>Level ${lv}</p>${evolveCard(p.id)}</div>
<div class="skills">${all.map((key) => {
    const [el, style] = key.split(":"), info = Arena.STYLES[style], owned = known.includes(key), short = lv < info.level ? "Needs level " + info.level : player.points < info.cost ? "Needs " + info.cost + " pts" : "";
    return `<section style="--ic:${TYPES[el][0]}"><div><b>${moveName("skill", el, style)}</b>${typeChip(el)}<p>${info.text || "Starting skill"}</p><small>Power ${info.power} · Use every ${info.wait} rounds</small></div>${key === use ? btn("Equipped", "equip", key, true) : owned ? btn("Equip", "equip", key) : btn(short || "Learn · " + info.cost + " pts", "learn", key, !!short)}</section>`;
  }).join("")}</div>`;
}
// Strongest matchups first, so a good pick is always in view.
function picker() {
  const foe = byId.get(player.cpu.id);
  const team = [...player.custom, ...Object.keys(player.cards).map((k) => byId.get(+k))].map((p) => {
    const lv = Arena.level(player, p.id), edge = Math.max(...p.types.map((t) => Arena.effect(t, foe.types))) / Math.max(...foe.types.map((t) => Arena.effect(t, p.types)));
    return { p, lv, edge, power: Math.round(total(p) * (1 + (lv - 1) * 0.03)) };
  }).sort((a, b) => b.power * Math.sqrt(b.edge) - a.power * Math.sqrt(a.edge));
  return `<fieldset class="team"><legend>Choose your fighter</legend>${team.map(({ p, lv, edge, power }, i) => `<label style="--ic:${TYPES[p.types[0]][0]}"><input type="radio" name="fighter" value="${p.id}" ${i ? "" : "checked"}>${picture(p, true)}<b>${esc(p.name)}</b><small>Lv ${lv} · ${power}${edge > 1.1 ? " · Strong" : edge < 0.9 ? " · Weak" : ""}</small></label>`).join("")}</fieldset>`;
}
// A fixed pixel grid keeps distant ridges, flags and foreground foliage aligned.
function terrain() {
  const c = get("terrain")?.getContext?.("2d");
  if (!c) return;
  let seed = 721;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function block(x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function disc(x, y, r, col) {
    for (let i = -r; i <= r; i++) {
      const w = Math.round(Math.sqrt(r * r - i * i));
      block(x - w, y + i, 2 * w + 1, 1, col);
    }
  }
  ["#594981", "#9860a1", "#dc7394", "#ff937a", "#ffb278", "#ffe090"].forEach(
    (col, i) => block(0, i * 17, 480, 20, col),
  );
  disc(330, 61, 37, "#fff3b0");
  for (let i = 0; i < 46; i++) {
    const x = random() * 480,
      y = random() * 78;
    for (let j = 0; j < 5; j++)
      block(
        x + random() * 32,
        y + j * 2,
        random() * 48 + 5,
        2,
        y < 35 ? "#ffadc178" : "#ffda977d",
      );
  }
  for (const [z, col] of ["#ba6382", "#814978", "#503961"].entries()) {
    let drift = 0;
    for (let x = 0; x < 480; x++) {
      drift = drift * 0.94 + random() * 3 - 1.5;
      const y =
        70 + z * 17 + 13 * Math.sin(x / 26 + z) + 6 * Math.sin(x / 9) + drift;
      block(x, y, 1, 156, col);
    }
  }
  function pine(x, y, h, col) {
    block(x - 1, y - h, 2, h, col);
    for (let i = 1; i < 5; i++) {
      const w = (i * h) / 18;
      for (let j = 0; j < w; j++)
        block(x - j, y - h + (i * h) / 7 + j * 1.4, j * 2 + 1, 3, col);
    }
  }
  for (let i = 0; i < 96; i++)
    pine(random() * 480, 126, 12 + random() * 38, "#382c54");
  block(0, 121, 480, 35, "#342544");
  for (let x = 0; x < 480; x += 3)
    block(x, 118 + random() * 5, 3, 7, "#633451");
  for (let y = 0; y < 34; y++) {
    const w = 28 + y * 2.8;
    block(330 - w, 122 + y, w * 2, 1, y < 10 ? "#fb9369" : "#c35b59");
    for (let i = 0; i < 4; i++)
      block(330 - w + random() * w * 2, 122 + y, random() * 6, 1, "#ffbf79");
  }
  for (const dir of [-1, 1]) {
    const x = 330 + dir * 59;
    block(x, 36, 3, 91, "#251d39");
    block(x, 39, 1, 84, "#ffbe70");
    block(x - 1, 33, 5, 5, "#ffde88");
    for (let i = 0; i < 27; i++) {
      const y = 40 + Math.round(2 * Math.sin(i / 5));
      block(x + dir * (i + 2), y, 1, 27 - (i > 17 ? i - 17 : 0), "#a82049");
      block(x + dir * (i + 2), y, 1, 22 - (i > 17 ? i - 17 : 0), "#f34448");
    }
    const cx = x + dir * 14;
    for (let i = -6; i <= 6; i++) {
      const w = 6 - Math.abs(i);
      block(cx - w, 53 + i, w * 2 + 1, 1, "#fff3ba");
    }
    for (let j = 0; j < 16; j++)
      pine(x + dir * (28 + random() * 95), 160, 35 + random() * 78, "#211e38");
  }
  for (let i = 0; i < 100; i++) {
    const x = random() * 480,
      y = 80 + random() * 76;
    if (Math.abs(x - 330) > 58) block(x, y, 1 + random() * 2, 2, "#ffb459");
  }
}
function foil(tier) {
  return `<div aria-hidden="true" class="foil ${tier === "Premium" ? "aurora" : "solar"}">
<b>Cubelume</b><svg viewBox="0 0 140 125" fill="none" stroke="currentColor">
<circle cx="70" cy="63" r="48" stroke-width="1"/><circle cx="70" cy="63" r="43" stroke-dasharray="1 5" stroke-width="5"/>
<path d="M1 75L44 50 70 2l16 44 53 4-44 27-25 46-18-46Z" fill="currentColor"/>
<path d="M35 68L57 57 70 28l8 26 27 1-22 14-13 28-11-28Z" fill="#181529"/>
<path d="M61 64l9-11 9 9-9 12Z" fill="currentColor"/>
</svg><strong>${tier}</strong><small>01 / ARENA SERIES</small></div>`;
}
function shop() {
  return `<div class="market"><h1>Card shop</h1><p>Classic gives 3 new cards. Premium gives 2 new cards. No duplicates.</p>
<div class="shelf">${[150, 500]
    .map((price, i) => {
      const tier = i ? "Premium" : "Classic";
      const count = i ? 2 : 3;
      const full = LUMES.length - collected.size < count;
      return `<section><div class="displayCase ${i ? "dusk" : "dawn"}">${foil(tier)}</div><div class="caption"><h2>${tier} · ${count} cards</h2>${btn("Buy · " + price + " pts", "buy", i, player.points < price || full)}</div>
<small>${full ? (collected.size === LUMES.length ? "Collection complete" : "Not enough missing cards for this pack") : price > player.points ? price - player.points + " more points needed" : "Ready to open"}</small></section>`;
    })
    .join("")}</div>
<div class="direct"><div><h2>Pick your Classic</h2><p>Choose a species for 450 pts.</p></div>
<input class="input" type="search" id="specific" aria-label="Find a specific card" placeholder="Search by name or number"></div><div id="choices"></div>
${btn("Earn points in Element trial", "ask", "type")}</div>`;
}
function trainerPass() {
  const count = (tier) =>
    Object.values(player.cards).filter((t) => t === tier).length;
  return `<section class="pass"><div class="identity"><span>${esc(player.name[0].toUpperCase())}</span><div><h1>${esc(player.name)}</h1>${token ? "Online" : "Offline"} trainer</div></div>
<dl>${[
    ["Cards", collected.size],
    ["Wins", player.wins],
    ["Best streak", player.best],
    ["Gold", count("Gold")],
    ["Premium", count("Premium")],
  ]
    .map(([label, n]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`)
    .join("")}</dl><ul class="badges">${[
    ["First win", player.wins > 0],
    ["10 wins", player.wins >= 10],
    ["50 wins", player.wins >= 50],
    ["Streak of 10", player.best >= 10],
    ["Tower floor 10", player.tower > 10],
    ["Tower floor 25", player.tower > 25],
    ["100 cards", collected.size >= 100],
    ["Creator", player.custom.length > 0],
  ].map(([label, done]) => `<li class="${done ? "done" : ""}">${done ? "★" : "☆"} ${label}</li>`).join("")}</ul></section>`;
}
function prize(id) {
  const p = byId.get(id),
    tier = player.cards[id];
  return `<article class="prize ${tier}" style="--ink:${TYPES[p.types[0]][1]}"><header>${num(id)} <b>${tier}</b></header>${portrait(id)}${typeRow(p)}<footer>HP ${p.stats[0]} · ATK ${p.stats[1]} · DEF ${p.stats[2]}</footer></article><p>Added to My index</p>`;
}
function shopResults() {
  const q = get("specific").value.trim().toLowerCase().replace(/^#/, "");
  get("choices").innerHTML =
    LUMES.filter((p) =>
      q ? p.name.toLowerCase().includes(q) || p.id === +q : p.id === current,
    )
      .slice(0, 8)
      .map(
        (p) =>
          `<div class="buyline">${picture(p, true)}<b>${num(p.id)} ${esc(p.name)}</b>${btn(collected.has(p.id) ? "Owned" : "Buy · 450 pts", "choose", p.id, collected.has(p.id) || player.points < 450)}</div>`,
      )
      .join("") || "<p>No matching cards</p>";
}

function lobby() {
  const unique = (a, b) =>
    Object.fromEntries(
      Object.entries(a).filter(([id, tier]) => tier === "Classic" && !b[id]),
    );
  const requests = invites
    .map((v) => {
      const incoming = v.to === player.name;
      const [theirs, ours] = v.looks || [], give = incoming ? ours : theirs,
        receive = incoming ? theirs : ours;
      return `<section class="notice"><strong>${incoming ? "From " + esc(v.from) : "Waiting for " + esc(v.to)}</strong>
${v.mode === "trade" ? `<div class="pair"><div>You give${portrait(give)}</div>${glyph("trade")}<div>You receive${portrait(receive)}</div></div>` : "Battle · " + esc(byId.get(v.id).name)}
${incoming ? btn(v.mode === "trade" ? "Accept trade · −5 pts" : "Accept battle", "accept", v.key) : ""}${btn(incoming ? "Decline" : "Cancel", "dismiss", v.key)}</section>`;
    })
    .join("");
  return `<h2>${tradeMode ? "Trade with trainers" : "Online battles"}</h2>
${btn(tradeMode ? "Switch to battles" : "Trade with trainers", "online", tradeMode ? "battle" : "trade")}
${requests}
${tradeMode ? "<p>Offer a Classic card they need, or one of your creations. Creations keep their level and skills. Each trader pays up to 5 pts. Offers expire in 60 seconds. Only one outgoing offer at a time.</p>" : "<p>Win +25 · Lose −10 · Tie 0. Choose your card.</p>"}
<div ${tradeMode && !invites.some((v) => v.mode === "battle" && v.to === player.name) ? "hidden" : ""}>${selector(player.cards, "mine")}</div>
${
  peers
    .map((p) => {
      const mine = unique(player.cards, p.cards),
        theirs = unique(p.cards, player.cards);
      return `<section class="notice"><h3>● ${esc(p.name)}</h3>${
        tradeMode
          ? Object.keys(mine).length + player.custom.length && Object.keys(theirs).length + p.custom.length
            ? `<div class="pair"><label>You give${selector(mine, "give" + p.name, false, player.custom)}</label><label>You receive${selector(theirs, "want" + p.name, false, p.custom)}</label></div>${btn(
                "Offer trade",
                "trade",
                p.name,
                invites.some((v) => v.from === player.name),
              )}`
            : "No eligible Classic cards to exchange."
          : btn(
              "Challenge",
              "battle",
              p.name,
              invites.some((v) => v.from === player.name),
            )
      }</section>`;
    })
    .join("") || "<p>Waiting for another trainer to join this server…</p>"
}
${player.history.length ? "<p>Latest · " + esc(player.history[0]) + "</p>" : ""}`;
}
// Only offline trainer progress travels. Account tokens never leave this browser.
function progressText() {
  const stars = locals.map((p,i) => load("stars.local." + p.name, i ? [] : load("favorites", [])));
  return JSON.stringify({arena:1, profiles:locals, stars, active:localIndex});
}
function decodeProgress(text) {
  const data = JSON.parse(text);
  const check = ok => Arena.check(ok, "Invalid backup. No trainers changed.");
  const raw = Array.isArray(data);
  check(raw || data?.arena === 1);
  const profiles = raw ? data : data.profiles;
  check(Array.isArray(profiles) && profiles.length > 0);
  const names = new Set(locals.map(p => p.name));
  const valid = id => Number.isInteger(id) && byId.has(id);
  return profiles.map((source,i) => {
    check(typeof source?.name === "string" && /^[a-zA-Z0-9_-]{2,16}$/.test(source.name));
    let name = source.name;
    for (let n=2; names.has(name); n++) {
      const suffix = "_" + n;
      name = source.name.slice(0,16-suffix.length) + suffix;
    }
    names.add(name);
    const cards = source.cards;
    check(cards && typeof cards === "object" && !Array.isArray(cards) && Object.keys(cards).length);
    for (const [id,tier] of Object.entries(cards)) {
      check(String(+id) === id && valid(+id) && ["Classic","Gold","Premium"].includes(tier));
    }
    const trainer = {name,cards,history:[]};
    for (const k of ["points","wins","streak","best","correct","played","trades","day","daily","judged"]) {
      const v = source[k] ?? 0;
      check(Number.isSafeInteger(v) && v >= 0);
      trainer[k] = v;
    }
    Arena.upgrade(trainer);
    if (source.tower !== undefined) { check(Number.isSafeInteger(source.tower) && source.tower > 0); trainer.tower = source.tower; }
    check(source.custom === undefined || (Array.isArray(source.custom) && source.custom.length <= 12));
    for (const c of source.custom || []) {
      check(Number.isSafeInteger(c?.id) && c.id > 5000 && !trainer.custom.some((v) => v.id === c.id));
      trainer.custom.push({ id: c.id, ...Arena.design(c) });
    }
    for (const [id, n] of Object.entries(source.xp || {})) {
      check(/^\d+$/.test(id) && Number.isSafeInteger(n) && n >= 0);
      trainer.xp[id] = n;
    }
    for (const [id, v] of Object.entries(source.skills || {})) {
      check(/^\d+$/.test(id) && (byId.has(+id) || trainer.custom.some((c) => c.id === +id)) && Array.isArray(v?.known));
      const { all } = Arena.skillsOf(trainer, +id);
      check([v.use, ...v.known].every((k) => all.includes(k)));
      trainer.skills[id] = { known: [...new Set(v.known)], use: v.use };
    }
    if (Array.isArray(source.history)) trainer.history = source.history.filter(v=>typeof v === "string").slice(0,6);
    const stars = raw ? [] : data.stars?.[i];
    check(Array.isArray(stars) && stars.every(valid));
    return {trainer, stars, active:i === data.active};
  });
}
function restoreProgress(rows) {
  const before = JSON.stringify(locals);
  const stored = localStorage.getItem("typefolio.profiles");
  Arena.check(stored === before, "Progress changed. Reopen the app and try again.");
  const start = locals.length;
  const next = locals.concat(rows.map(r=>r.trainer));
  for (const {trainer, stars} of rows) {
    const k = "typefolio.stars.local." + trainer.name;
    localStorage.setItem(k, JSON.stringify(stars));
  }
  localStorage.setItem("typefolio.profiles", JSON.stringify(next));
  locals.push(...rows.map(r=>r.trainer));
  local(start + Math.max(0,rows.findIndex(r=>r.active)));
}
function backupPanel() {
  return '<section><h2>Collection backup</h2><p>Offline trainers, card tiers, points, wins and favourites. Keep your copy private. Online accounts and artwork are excluded.</p>' +
    btn("Select backup text", "exportProgress") +
    '<p>Copy the selected text to a private note. To restore, replace the text below with your backup or the old app’s typefolio.profiles value.</p>' +
    '<textarea id="progressData" class="input" style="width:100%;height:9rem;font-size:16px" aria-label="Collection data" spellcheck="false"></textarea>' +
    btn("Preview restore", "previewProgress") + '<div id="restoreSummary" role="status"></div></section>';
}
let previewText = "";
function body() {
  switch (screen) {
    case "quiz":
      return quiz();
    case "lobby":
      return lobby() + btn("Go offline", "leave");
    case "backup": return backupPanel();
    case "profiles":
      return `${tradeMode ? "" : trainerPass()}<h2>${tradeMode ? "Trade with trainers" : "Trainer profiles"}</h2>${tradeMode ? "<p>Choose an online trainer or join online to offer a trade.</p>" : ""}${!token && !tradeMode ? btn("Back up or restore", "panel", "backup") : ""}<p>Offline · saved here</p>${locals.map((p, i) => btn(p.name, "local", i)).join("")}<p>Online · access saved in this browser</p>${load(
        "accounts",
        [],
      )
        .map((a, i) => btn(a.name, "login", i))
        .join(
          "",
        )}${token ? btn("Go offline", "leave") : '<h3>New trainer</h3><input class="input" maxlength="16" id="trainer" placeholder="Trainer name">' + btn("Create offline", "create") + btn("Join online", "join")}<p>Online and offline collections are separate. Anyone using this browser can access these profiles.</p><p><a href="https://mdbinyameen.github.io/cubelume/">Privacy policy</a></p>`;
    case "shop":
      return shop();
    case "cpu": {
      const c = player.cpu, tower = c.mode === "tower";
      if (c.mode !== "trade") {
        const foe = byId.get(c.id);
        return `<div class="game-question"><h2>${tower ? "Sky Tower · Floor " + player.tower + (player.tower % 5 ? "" : " · Boss") : "CPU battle"}</h2>${portrait(c.id)}${typeRow(foe)}<p>${tower ? "Win " + Math.min(100, 20 + player.tower * 2) + " pts. Losing costs nothing. Every fifth floor has a boss that drops a Gold card." : "Win +25 · Lose −10."}</p>${picker()}${btn("Fight", "cpu")}</div>`;
      }
      return `<div class="game-question"><h2>CPU trade</h2>${portrait(c.id)}<p>Swap one Classic or one of your creations, or back out to keep it. A creation you trade away is gone for good. Leaving without choosing saves this offer.</p>${selector(player.cards, "mine", true, player.custom)}${btn("Confirm trade · −" + Math.min(player.points,5) + " pts", "cpu")}${btn("Back out · −" + Math.min(player.points,2) + " pts", "backout")}</div>`;
    }
    case "fight":
    case "replay":
      return fightView();
    case "workshop":
      return workshop();
    case "dojo":
      return dojo();
    case "judged":
      return judgedView();
    case "evolve":
      return evolveView();
    case "sealed":
      return `<div class="unseal"><h1>${result.cards?.length || 1} cards ready</h1><button class="tear" data-cmd="unseal">${foil(player.cards[result.card])}<span>Tap to reveal</span></button><p>Already saved to My index</p></div>`;
    case "reward":
      return `<div class="game-question reveal">${result.x ? `<div class="pair">${portrait(result.x)}${portrait(result.y)}</div>` : ""}<h3>${esc(player.history[0])}</h3>${[
        ...(result.cards || [result.card]),
        result.reward,
        result.otherReward,
      ]
        .filter((id) => player.cards[id] || (id > 5000 && lume(id)))
        .map((id) => (player.cards[id] ? prize(id) : creationCard(lume(id))))
        .join(
          "",
        )}${result.done && Arena.evolution(player, result.x).why === "" ? evolveCard(result.x) : ""}${result.done ? btn(result.tower ? (result.won ? "Next floor" : "Try again") : "Battle again", "offer", result.tower ? "tower" : "battle") : ""}${btn("My index", "index")}${btn("Card shop", "panel", "shop")}</div>`;
    case "paint":
      return studio();
    default:
      return hub();
  }
}
function navBar() {
  const here = page === "play" ? screen : page === "collection" ? "mine" : null;
  get("quick").innerHTML = [
    ["battle", "Arena", ""],
    ["index", "My index", "mine"],
    ["shop", "Shop", "shop"],
    ["profile", "Trainer", "profiles"],
  ]
    .map(
      ([icon, label, to]) =>
        `<button data-cmd="shortcut" data-val="${to}" ${here === to ? 'aria-current="page"' : ""}>${glyph(icon)}${label}</button>`,
    )
    .join("");
}
function renderPlay() {
  if (screen === "evolve" && !result?.from) screen = "";
  if (screen === "judged" && !result?.made) screen = "workshop";
  if (screen === "fight" && !player.fight) screen = "";
  const selections =
    screen === "lobby"
      ? Array.from(document.querySelectorAll(".arena select"), (el) => [
          el.id,
          el.value,
        ])
      : [];
  const previous = get("specific")?.value || "";
  const focused = get("specific")?.matches?.(":focus");
  get("main").innerHTML =
    `<div class="arena" data-view="${screen}"><div class="row">${screen ? btn("‹ Arena", "panel") : btn(player.name + " ▾", "panel", "profiles")}<span id="presence">${disconnected ? "Reconnecting…" : token ? "● Online" : "Offline"}</span><b>${glyph("coin")} ${player.points} pts</b></div>${body()}</div>`;
  for (const [id, value] of selections) {
    const select = get(id);
    if (select && [...select.options].some((o) => o.value === value))
      select.value = value;
  }
  navBar();
  if (!screen) terrain();
  if (screen === "sealed") get("main").querySelector?.(".tear")?.focus();
  if (screen === "lobby")
    for (const select of document.querySelectorAll(".notice select")) {
      const preview = document.createElement("span");
      preview.className = "offerPreview";
      select.before(preview);
      select.onchange = () => {
        const made = select.id.startsWith("want") ? peers.find((p) => "want" + p.name === select.id)?.custom : player.custom;
        preview.innerHTML = picture(byId.get(+select.value) || made.find((c) => c.id === +select.value), true);
      };
      select.onchange();
    }
  if (screen === "shop") {
    get("specific").value = previous;
    if (focused) get("specific").focus();
    get("specific").oninput = shopResults;
    shopResults();
  }
  if (screen === "paint") paint();
  if (screen === "workshop") mountWorkshop();
  if (screen === "evolve") mountEvolution();
  if (screen === "dojo") get("student").onchange = (e) => { dojoId = +e.target.value; renderPlay(); };
  if (["fight", "replay"].includes(screen)) mountFight();
}
document.addEventListener("click", async (e) => {
  const target = e.target.closest("[data-cmd]");
  if (!target) return;
  const { cmd, val } = target.dataset;
  const id = Number(document.querySelector('[name="fighter"]:checked')?.value ?? get("mine")?.value);
  sound("tap");
  if (cmd === "speed") { save("fast", load("fast", 1) === 1 ? 2 : 1); target.textContent = load("fast", 1) + "×"; return; }
  if (cmd === "sound") { save("sound", !load("sound", true)); target.textContent = load("sound", true) ? "Sound on" : "Sound off"; target.setAttribute("aria-pressed", load("sound", true)); return; }
  if (cmd === "auto") { auto = !auto; target.setAttribute("aria-pressed", auto); return autoMove(); }
  if (cmd === "endReplay") return endFight(result);
  if (cmd === "surprise") { surprise(); return renderPlay(); }
  if (cmd === "unpaint") { draft.art.paint = {}; return renderPlay(); }
  if (cmd === "exportProgress" && !token) {
    const field = get("progressData");
    field.value = progressText();
    field.focus(); field.select();
    get("restoreSummary").textContent = "Use Copy, then paste into a private note.";
    return;
  }
  if (["previewProgress","restoreProgress"].includes(cmd) && !token && !busy) {
    const box = get("restoreSummary");
    try {
      const text = get("progressData").value.trim();
      const rows = decodeProgress(text);
      if (cmd === "previewProgress") {
        previewText = text;
        box.innerHTML = rows.map(({trainer:p,stars}) => '<p>' + esc(p.name) + ' · ' + Object.keys(p.cards).length + ' cards · ' + p.points + ' pts · ' + stars.length + ' favourites</p>').join("") + '<p>Your existing trainers will stay unchanged.</p>' + btn("Restore as new trainers", "restoreProgress");
      } else {
        Arena.check(text === previewText, "Preview the new text first.");
        restoreProgress(rows);
        previewText = "";
        toast("Restored as new trainers");
      }
    } catch (err) { box.textContent = err instanceof SyntaxError ? "Paste a complete backup first." : err.message; }
    return;
  }
  if (cmd === "unseal" && screen === "sealed") {
    screen = "reward";
    renderPlay();
    return;
  }
  if (cmd === "shortcut") {
    tradeMode = false;
    if (val === "mine") return route("mine");
    if (page !== "play") route("play");
    return panel(val);
  }
  if (cmd === "online") {
    tradeMode = val === "trade";
    return panel(token ? "lobby" : "profiles");
  }
  if (cmd === "panel") {
    if (val === "profiles") tradeMode = false;
    return panel(val);
  }
  if (cmd === "index") return route("mine");
  if (busy) return;
  if (cmd === "leave") return move({ op: "leave" });
  if (cmd === "local") {
    if (token) await move({ op: "leave" });
    return local(+val);
  }
  if (cmd === "login") {
    if (token) await move({ op: "leave" });
    return move({ op: "sync" }, load("accounts", [])[val].key);
  }
  if (cmd === "create") {
    try {
      const s = Arena.create(get("trainer").value.trim());
      Arena.check(!locals.some((p) => p.name === s.name), "Name already taken");
      locals.push(s);
      local(locals.length - 1);
    } catch (e) {
      toast(e.message);
    }
    return;
  }
  if (cmd === "join")
    return move({ op: cmd, name: get("trainer").value.trim() });
  if (cmd === "battle" || cmd === "trade")
    return move({
      op: "invite",
      mode: cmd,
      id: cmd === "trade" ? Number(get("give" + val).value) : id,
      to: val,
      want: cmd === "trade" ? Number(get("want" + val).value) : undefined,
    });
  if (["dismiss", "accept"].includes(cmd))
    return move({
      op: cmd,
      key: val,
      from: invites.find((v) => v.key === val)?.from,
      id,
    });
  if (cmd === "act") return sceneBusy ? undefined : move({ op: "act", move: val });
  if (cmd === "craft") {
    const before = player.custom.length;
    await move({ op: "craft", lume: draft, learn: draft.learn });
    if (player.custom.length > before) { draft = blank(); draft.learn = []; sound("win"); }
    return;
  }
  if (cmd === "scrap") return confirm("Remove this creature for good?") ? move({ op: "scrap", id: +val }) : undefined;
  if (cmd === "flee") return confirm("Give up this battle? It counts as a defeat.") ? move({ op: "flee" }) : undefined;
  if (cmd === "dojo") {
    if (val) dojoId = +val;
    if (page !== "play") route("play");
    return panel("dojo");
  }
  if (cmd === "learn" || cmd === "equip") return move({ op: cmd, id: dojoId, skill: val });
  if (cmd === "ascend") return move({ op: "ascend", id: +val });
  if (cmd === "choose") return move({ op: "choose", id: +val });
  if (cmd === "cpu") return move({ op: player.cpu.mode, id });
  move({ op: cmd, kind: val, answer: val, mode: val, premium: val === "1" });
});
setInterval(() => {
  if (
    page === "play" &&
    !screen &&
    get("terrain") &&
    player.daily < Math.floor(Date.now() / 86400000) &&
    document.querySelector?.('[data-cmd="checkin"]:disabled')
  )
    renderPlay();

  if (token && !document.hidden) move({ op: "sync" });
}, 5000);
refresh();
switchPage("play");
const inks = [
  "#ef5665",
  "#ffbc36",
  "#61dab4",
  "#7895f7",
  "#ae77dd",
  "#fffaf2",
  "#27314b",
];
function studio() {
  const ref = byId.get(current);
  return `<h2>Color Studio</h2><div class="studioGrid"><section><label for="reference">Index reference</label>
<select class="select" id="reference">${LUMES.map((p) => `<option value="${p.id}" ${p.id === current ? "selected" : ""}>${num(p.id)} ${esc(p.name)}</option>`).join("")}</select>
<div id="sample">${portrait(ref.id)}${typeRow(ref)}</div>
<p>Use your own line art for the selected entry. Changing the reference keeps your drawing.</p>
<label class="chip">Load PNG or JPEG<input hidden id="upload" type="file" accept="image/png,image/jpeg"></label>
<button class="chip" id="bonus">Moth puzzle</button></section><section>
<div id="palette">${inks.map((color, i) => `<button style="background:${color}" aria-label="Color ${i + 1}">${i + 1}</button>`).join("")}</div>
<div id="progress" role="status">Draw below, or load line art and tap an area to fill it.</div>
<div id="tools"><button class="chip" id="brush">Brush</button><button class="chip" id="fill">Fill</button><button class="chip" id="outline" disabled>Make outlines</button><button class="chip" id="undo">Undo</button></div>
<canvas id="paper" width="640" height="640"></canvas>
<div id="puzzle" hidden><svg id="moth" viewBox="0 0 320 244" fill="white" stroke="#202940" stroke-width="4" stroke-linejoin="round">
<path fill="none" d="M160 88Q157 35 128 22M160 88Q163 35 192 22"/>
${[1, -1]
  .map(
    (dir) => `<g transform="translate(160 0) scale(${dir} 1)">
<path d="M0 130Q-135 92 -112 211Q-35 239 0 130Z"/>
<path d="M0 130Q-8 55 -140 31Q-156 158 0 150Z"/>
<circle cx="-81" cy="95" r="25"/>
<path d="M-81 76L-76 90L-62 95L-76 100L-81 114L-86 100L-100 95L-86 90Z"/>
<circle cx="-74" cy="181" r="16"/></g>`,
  )
  .join("")}
<ellipse cx="160" cy="146" rx="23" ry="61"/><circle cx="160" cy="90" r="31"/>
<path fill="#202940" d="M147 84v9m26-9v9" stroke-linecap="round"/>
<path fill="none" d="M154 100q6 8 12 0"/>
</svg><button class="chip" id="resetPaint">New puzzle</button></div></section></div>`;
}
function paint() {
  let ink = 0;
  const colors = [...get("palette").children];
  colors.forEach(
    (b, i) =>
      (b.onclick = () => {
        ink = i;
        colors.forEach((c) => c.setAttribute("aria-pressed", c === b));
      }),
  );
  colors[0].click();
  const parts = [...get("moth").querySelectorAll("g > *,ellipse,svg > circle")];
  const targets = shuffle([0, 1, 2, 3, 4]);
  const centers = [
    [105, 185],
    [122, 112],
    [79, 75],
    [79, 98],
    [86, 184],
    [215, 185],
    [198, 112],
    [241, 75],
    [241, 98],
    [234, 184],
    [160, 154],
    [160, 77],
  ];
  const update = () => {
    const n = parts.filter((p) => p.dataset.done).length;
    get("progress").textContent =
      n === parts.length
        ? "Perfect match!"
        : n + " / " + parts.length + " matched";
  };
  parts.forEach((part, i) => {
    const label = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "text",
    );
    const goal = targets[i % 5];
    label.setAttribute("x", centers[i][0]);
    label.setAttribute("y", centers[i][1]);
    label.textContent = goal + 1;
    get("moth").append(label);
    part.onclick = () => {
      part.setAttribute("fill", inks[ink]);
      if (ink === goal) part.dataset.done = "yes";
      else delete part.dataset.done;
      label.style.display = part.dataset.done ? "none" : "";
      update();
    };
  });
  function puzzle(on) {
    get("puzzle").hidden = !on;
    get("tools").hidden = on;
    get("paper").hidden = on;
    get("bonus").textContent = on ? "Back to drawing" : "Moth puzzle";
    if (on) update();
    else
      get("progress").textContent = "Drag to draw or tap a region with Fill.";
  }
  get("bonus").onclick = () => puzzle(get("puzzle").hidden);
  get("resetPaint").onclick = () => {
    panel("paint");
    get("bonus").click();
  };
  get("reference").onchange = (e) => {
    const p = byId.get(+e.target.value);
    get("sample").innerHTML = portrait(p.id) + typeRow(p);
    setColors(p);
  };
  function setColors(p) {
    const t = TYPES[p.types[0]];
    inks.splice(0, 3, t[0], t[2], TYPES[p.types.at(-1)][0]);
    if (inks[0] === inks[2]) inks[2] = "#ffbc36";
    colors.forEach((b, i) => (b.style.background = inks[i]));
  }
  setColors(byId.get(current));
  const paper = get("paper"),
    ctx = paper.getContext("2d");
  let fill = false;
  const history = [];
  function snapshot() {
    if (history.length >= 8) history.shift();
    history.push(ctx.getImageData(0, 0, 640, 640));
  }
  function mode(value) {
    fill = value;
    get("brush").disabled = !fill;
    get("fill").disabled = fill;
  }
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 640, 640);
  mode(false);
  get("brush").onclick = () => mode(false);
  get("fill").onclick = () => mode(true);
  get("undo").onclick = () => {
    if (history.length) ctx.putImageData(history.pop(), 0, 0);
  };
  get("outline").onclick = () => {
    snapshot();
    const src = history.at(-1).data;
    const image = ctx.createImageData(640, 640);
    image.data.fill(255);
    // Trace contrasting edges on the uploaded image, leaving flat regions fillable.
    for (let y = 2; y < 638; y++)
      for (let x = 2; x < 638; x++) {
        const i = (y * 640 + x) * 4;
        let edge = false;
        for (let k = i; k < i + 3; k++)
          if (
            Math.abs(src[k + 8] - src[k - 8]) > 48 ||
            Math.abs(src[k - 5120] - src[k + 5120]) > 48
          )
            edge = true;
        if (edge) image.data.set([29, 34, 53], i);
      }
    ctx.putImageData(image, 0, 0);
    mode(true);
  };
  get("upload").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const img = await createImageBitmap(file);
      snapshot();
      const scale = 640 / Math.max(img.width, img.height);
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 640, 640);
      ctx.drawImage(
        img,
        (640 - img.width * scale) / 2,
        (640 - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      );
      img.close();
      get("outline").disabled = false;
      puzzle(false);
      mode(true);
      e.target.value = "";
    } catch {
      toast("Choose a PNG or JPEG image");
    }
  };
  paper.onpointerdown = (e) => {
    snapshot();
    const x = Math.floor((e.offsetX * 640) / paper.clientWidth),
      y = Math.floor((e.offsetY * 640) / paper.clientHeight);
    if (fill) {
      const image = ctx.getImageData(0, 0, 640, 640),
        data = image.data;
      const target = data.slice(4 * (y * 640 + x), 4 * (y * 640 + x) + 3);
      const rgb = inks[ink]
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16));
      const stack = [y * 640 + x],
        visited = new Uint8Array(640 * 640);
      while (stack.length) {
        const i = stack.pop();
        if (visited[i]) continue;
        visited[i] = 1;
        if (target.some((v, k) => Math.abs(data[i * 4 + k] - v) > 30)) continue;
        data.set(rgb, i * 4);
        if (i % 640) stack.push(i - 1);
        if (i % 640 < 639) stack.push(i + 1);
        if (i >= 640) stack.push(i - 640);
        if (i < 639 * 640) stack.push(i + 640);
      }
      ctx.putImageData(image, 0, 0);
      return;
    }
    paper.setPointerCapture(e.pointerId);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 16;
    ctx.lineCap = "round";
    ctx.strokeStyle = inks[ink];
    paper.onpointermove(e);
  };
  paper.onpointermove = (e) => {
    if (fill || !paper.hasPointerCapture(e.pointerId)) return;
    ctx.lineTo(
      (e.offsetX * 640) / paper.clientWidth,
      (e.offsetY * 640) / paper.clientHeight,
    );
    ctx.stroke();
  };
}
