"use strict";
const TYPES = {
  ember: ["#e9713f", "#8f3426", "#ffd9b0", "#74381c", "▲"],
  tide: ["#4a97d6", "#23507e", "#cbe8ff", "#1f5078", "≈"],
  moss: ["#68b454", "#2e5c36", "#d5f5ba", "#244a26", "✳"],
  volt: ["#e3b72f", "#7b5d17", "#ffee9e", "#4d3e05", "ϟ"],
  frost: ["#6cc6d6", "#317685", "#dcf7fd", "#1d5a68", "❄"],
  stone: ["#b39a66", "#6b5535", "#ecdfbb", "#5b4726", "⬡"],
  gale: ["#5fbfa0", "#2c6a58", "#d2f7ea", "#215847", "⌁"],
  toxin: ["#b86cc9", "#5a2f6b", "#f0d8f7", "#633b70", "✣"],
  lumen: ["#e0c65a", "#7d6a25", "#fff6c4", "#584a10", "✦"],
  shade: ["#7d72b8", "#3a3361", "#e1dcfa", "#443b70", "◐"],
};
const STATS = ["Health", "Power", "Armor", "Focus", "Ward", "Speed"];
const get = (id) => document.getElementById(id),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (s) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[s],
    ),
  cap = (v) =>
    String(v ?? "")
      .replace(/-/g, " ")
      .replace(/^./, (c) => c.toUpperCase()),
  pretty = (v) =>
    String(v ?? "")
      .replace(/^(.)|-(.)/g, (_, a, b) => " " + (a || b).toUpperCase())
      .trim();
const num = (id) => "#" + String(id).padStart(4, "0"),
  gen = (id) => REGIONS.indexOf(Arena.region(id)) + 1,
  total = (p) => p.stats.reduce((a, b) => a + b, 0);
const byId = new Map(LUMES.map((p) => [p.id, p])),
  typeNames = Object.keys(TYPES);
function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("typefolio." + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, val) {
  try {
    localStorage.setItem("typefolio." + key, JSON.stringify(val));
  } catch {}
}
function applyTheme(dark) {
  const theme = dark ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  const button = get("theme");
  button.setAttribute("aria-pressed", String(dark));
  button.title = dark ? "Use light theme" : "Use dark theme";
  button.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${dark ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>' : '<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/>'}</svg><span>${dark ? "Light" : "Dark"}</span>`;
  document.querySelector('meta[name="theme-color"]').content = dark
    ? "#1b1918"
    : "#f6f1e6";
}
applyTheme(load("theme", "light") === "dark");
get("theme").onclick = () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  applyTheme(dark);
  save("theme", dark ? "dark" : "light");
};
let collected = new Set(load("collected", []).filter((id) => byId.has(id))),
  favorites = new Set(load("favorites", []).filter((id) => byId.has(id)));
let current = byId.has(load("current", 1)) ? load("current", 1) : 1,
  page = "deck",
  filter = { query: "", type: "all", gen: "all" },
  pageLimit = 60,
  collectionTab = "collected",
  deckIds = LUMES.map((p) => p.id),
  animation = "",
  toastTimer;
function rand(list) {
  return list[Math.floor(Math.random() * list.length)];
}
function shuffle(list) {
  return list
    .map((v) => [Math.random(), v])
    .sort((a, b) => a[0] - b[0])
    .map((a) => a[1]);
}
function toast(message) {
  const t = get("toast");
  t.textContent = message;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}
function typeChip(type) {
  let c = TYPES[type] || TYPES.normal;
  return (
    '<span class="type" style="--tc:' +
    c[2] +
    ";--tf:" +
    c[3] +
    '"><span>' +
    c[4] +
    "</span>" +
    esc(type) +
    "</span>"
  );
}
function typeRow(p) {
  return '<div class="type-row">' + p.types.map(typeChip).join("") + "</div>";
}
function go(id, opts = {}) {
  if (!byId.has(id)) return;
  current = id;
  save("current", id);
  if (!deckIds.includes(id) || opts.reset) deckIds = LUMES.map((p) => p.id);
  animation = opts.animation || "";
  switchPage("deck");
}
function switchPage(next) {
  if (next !== "deck" && get("sheet").open) get("sheet").close();
  get("main").dataset.page = next;
  page = next;
  document.querySelectorAll(".bottom-nav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.page === next);
    if (b.dataset.page === next) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  render();
  navBar();
  window.scrollTo(0, 0);
}
function persistCollection() {
  save("stars." + profileKey(), [...favorites]);
}
function toggleCollect(id) {
  route(collected.has(id) ? "mine" : "play");
  if (!collected.has(id)) panel("shop");
}
function toggleFavorite(id) {
  if (favorites.has(id)) {
    favorites.delete(id);
    toast("Removed from favourites");
  } else {
    favorites.add(id);
    toast("Added to favourites");
  }
  persistCollection();
  if (page === "deck") renderDeck();
  else if (page === "collection") renderCollection();
  updateSheetButtons(id);
}
function updateSheetButtons(id) {
  const btn = get("sheetCollect");
  if (btn && +btn.dataset.id === id)
    btn.textContent = collected.has(id) ? "✓ My index" : "Card shop";
  const fav = get("sheetFavorite");
  if (fav && +fav.dataset.id === id)
    fav.textContent = favorites.has(id)
      ? "♥ Saved to favourites"
      : "♡ Add to favourites";
}
function summary(p) {
  const top = p.stats.indexOf(Math.max(...p.stats)),
    typing = p.types.map(cap).join(" / ");
  return (
    typing +
    " creature from " +
    Arena.region(p.id) +
    ". Its highest stat is " +
    STATS[top].toLowerCase() +
    " (" +
    p.stats[top] +
    "), with a total of " +
    total(p) +
    "."
  );
}
function navigateDeck(step) {
  const i = deckIds.indexOf(current),
    target = deckIds[i + step];
  if (target) go(target, { animation: step > 0 ? "in-next" : "in-prev" });
  else toast(step > 0 ? "End of this deck" : "Start of this deck");
}
function randomDeck() {
  go(rand(deckIds), { animation: "in-next" });
}
const wide = () =>
  typeof matchMedia !== "undefined" && matchMedia("(min-width: 600px)").matches;
const lume = (id) => byId.get(id) || player.custom?.find((c) => c.id === id);
function picture(p, small = false) {
  const size = small ? 144 : 460;
  return `<canvas class="${small ? "thumb" : "portrait"}" role="img" aria-label="${esc(p.name)}" data-art="${byId.has(p.id) ? p.id : esc(JSON.stringify(p.art))}" width="${size}" height="${size}"></canvas>`;
}
// Pictures are drawn on the device, and only when they scroll near the screen.
if (typeof MutationObserver !== "undefined") {
  const near = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      near.unobserve(target);
      const { art } = target.dataset;
      drawLume(target, art[0] === "{" ? JSON.parse(art) : byId.get(+art).art);
    }
  }, { rootMargin: "300px" });
  new MutationObserver((changes) => {
    for (const { addedNodes } of changes)
      for (const node of addedNodes)
        if (node.nodeType === 1) {
          if (node.matches("canvas[data-art]")) near.observe(node);
          for (const c of node.querySelectorAll("canvas[data-art]")) near.observe(c);
        }
  }).observe(document.documentElement, { childList: true, subtree: true });
}
function renderDeck() {
  const p = byId.get(current),
    c = TYPES[p.types[0]],
    i = deckIds.indexOf(current);
  get("main").innerHTML =
    `<article id="swipeCard" class="field ${animation}" style="--tone:${c[0]};--deep:${c[1]};--tint:${c[2]}">
 <section class="vista"><div class="sun"></div><div class="hills"></div><div class="hill2"></div>
 <div class="stamp">${num(p.id)}</div>
 <button class="heart" aria-label="Toggle favourite" data-action="favorite" data-id="${p.id}" aria-pressed="${favorites.has(p.id)}">${favorites.has(p.id) ? "♥" : "♡"}</button>
 ${picture(p)}</section>
 <section class="bio"><div class="region">${Arena.region(p.id)} &nbsp; / &nbsp; ${["First", "Second", "Final"][p.stage]} form</div>
 <h1>${esc(p.name)}</h1>${typeRow(p)}
 <p class="overview">${esc(summary(p))}</p>
 <div class="tools"><button data-action="collect" data-id="${p.id}">${collected.has(p.id) ? "✓ In my index" : "Card shop"}</button><button data-action="detail" data-id="${p.id}">Full profile</button><button data-action="playHere">Arena</button></div>
 <div class="pager"><button aria-label="Previous card" data-action="prev" ${i === 0 ? "disabled" : ""}>↑</button><span>${i + 1} / ${deckIds.length.toLocaleString()} · Swipe up for next</span><button aria-label="Next card" data-action="next" ${i === deckIds.length - 1 ? "disabled" : ""}>↓</button></div>
 </section></article>`;
  animation = "";
  let start;
  const card = get("swipeCard");
  card.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button") || !e.isPrimary) return;
    start = e;
    card.setPointerCapture(e.pointerId);
  });
  card.addEventListener("pointercancel", () => (start = null));
  card.addEventListener("pointerup", (e) => {
    if (!start) return;
    let x = e.clientX - start.clientX,
      y = e.clientY - start.clientY;
    start = null;
    if (Math.max(Math.abs(x), Math.abs(y)) < 40) return;
    if (Math.abs(x) > Math.abs(y)) x > 0 ? showMenu() : profileView();
    else navigateDeck(y < 0 ? 1 : -1);
  });
  if (
    wide() &&
    (!get("sheet").open || get("sheet").dataset.id !== String(current))
  )
    openProfile(current);
}
function profileView() {
  if (wide()) {
    get("sheet").scrollTop = 0;
    get("sheet").focus();
  } else openProfile(current);
}
function showMenu() {
  get("drawer").showModal();
}
function route(key) {
  if (get("drawer").open) get("drawer").close();
  if (key === "random") {
    deckIds = LUMES.map((p) => p.id);
    randomDeck();
    return;
  }
  if (key === "mine" || key === "fav") {
    collectionTab = key === "mine" ? "collected" : "favorites";
    switchPage("collection");
    return;
  }
  if (key === "index") {
    filter = { query: "", type: "all", gen: "all" };
    pageLimit = 60;
  }
  if (key === "deck") deckIds = LUMES.map((p) => p.id);
  if (key === "play") screen = "";
  switchPage(key);
}
function matchIndex(p) {
  let q = filter.query.trim().toLowerCase().replace(/^#/, ""),
    n = q.replace(/^0+/, "");
  return (
    (!q || p.name.toLowerCase().includes(q) || String(p.id) === n) &&
    (filter.type === "all" || p.types.includes(filter.type)) &&
    (filter.gen === "all" || gen(p.id) === +filter.gen)
  );
}
function miniCard(p) {
  const c = TYPES[p.types[0]] || TYPES.normal;
  return (
    '<button class="index-card ' +
    (player.cards[p.id] || "") +
    '" style="--ic:' +
    c[0] +
    '" data-action="open-card" data-id="' +
    p.id +
    '"><div class="card-no">' +
    num(p.id) +
    '<span class="card-status">' +
    (collected.has(p.id)
      ? player.cards[p.id]
      : favorites.has(p.id)
        ? "♥"
        : "") +
    "</span></div>" +
    picture(p, true) +
    '<div class="card-label">' +
    esc(p.name) +
    '</div><div class="small-types">' +
    p.types.join(" · ") +
    "</div></button>"
  );
}
function renderIndex() {
  get("main").innerHTML =
    '<h1 class="page-title">Full index</h1><p class="subtext">Search all ' +
    LUMES.length.toLocaleString() +
    ' creatures and open any card.</p><input class="input" id="search" type="search" aria-label="Search creatures" placeholder="Search name or number" value="' +
    esc(filter.query) +
    '"><div class="filters"><select class="select" id="typeFilter" aria-label="Filter by element"><option value="all">All elements</option>' +
    typeNames
      .slice()
      .sort()
      .map(
        (t) =>
          '<option value="' +
          t +
          '" ' +
          (filter.type === t ? "selected" : "") +
          ">" +
          cap(t) +
          "</option>",
      )
      .join("") +
    '</select><select class="select" id="genFilter" aria-label="Filter by region"><option value="all">All regions</option>' +
    Array.from(
      { length: 9 },
      (_, i) =>
        '<option value="' +
        (i + 1) +
        '" ' +
        (filter.gen === String(i + 1) ? "selected" : "") +
        ">" +
        REGIONS[i] +
        "</option>",
    ).join("") +
    '</select></div><div id="indexResults"></div>';
  get("search").addEventListener("input", (e) => {
    filter.query = e.target.value;
    pageLimit = 60;
    renderIndexResults();
  });
  get("typeFilter").addEventListener("change", (e) => {
    filter.type = e.target.value;
    pageLimit = 60;
    renderIndexResults();
  });
  get("genFilter").addEventListener("change", (e) => {
    filter.gen = e.target.value;
    pageLimit = 60;
    renderIndexResults();
  });
  renderIndexResults();
}
function renderIndexResults() {
  const matches = LUMES.filter(matchIndex),
    out = get("indexResults");
  out.innerHTML =
    '<div class="filter-summary">' +
    matches.length.toLocaleString() +
    " matching cards</div>" +
    (matches.length
      ? '<div class="index-grid">' +
        matches.slice(0, pageLimit).map(miniCard).join("") +
        "</div>" +
        (matches.length > pageLimit
          ? '<button class="secondary load-more" data-action="load-more">Show next ' +
            Math.min(60, matches.length - pageLimit) +
            " cards</button>"
          : "")
      : '<div class="notice"><strong>No cards found</strong>Try another name, number, or filter.</div>');
}
function creationCard(p) {
  return `<button class="index-card ${p.tier}" style="--ic:${TYPES[p.types[0]][0]}" data-cmd="dojo" data-val="${p.id}"><div class="card-no">Judge ${p.score}<span class="card-status">${p.tier}</span></div>${picture(p, true)}<div class="card-label">${esc(p.name)}</div><div class="small-types">${p.types.join(" · ")} · by ${esc(p.by || player.name)}</div></button>`;
}
function renderCollection() {
  const list = LUMES.filter((p) =>
    (collectionTab === "collected" ? collected : favorites).has(p.id),
  );
  get("main").innerHTML =
    '<h1 class="page-title">My index</h1><p class="subtext">' +
    esc(player.name) +
    " · " +
    (token ? "Online" : "Offline") +
    ' collection</p><div class="profile-progress"><span class="muted">Index completion</span><h2>' +
    collected.size +
    ' <span style="font-size:20px;letter-spacing:0;color:#a8c5a3">/ ' +
    LUMES.length +
    '</span></h2><span class="muted">' +
    ((collected.size / LUMES.length) * 100).toFixed(1) +
    '% collected</span><div class="progress-track"><i style="width:' +
    (collected.size / LUMES.length) * 100 +
    '%"></i></div></div><div class="collection-tabs"><button class="tab-btn ' +
    (collectionTab === "collected" ? "active" : "") +
    '" data-action="collection-tab" data-tab="collected">Collected (' +
    collected.size +
    ')</button><button class="tab-btn ' +
    (collectionTab === "favorites" ? "active" : "") +
    '" data-action="collection-tab" data-tab="favorites">Favourites (' +
    favorites.size +
    ")</button></div>" +
    (collectionTab === "collected" && player.custom.length
      ? '<h2>My creations (' + player.custom.length + ')</h2><div class="index-grid">' + player.custom.map(creationCard).join("") + "</div><h2>Cards</h2>"
      : "") +
    (list.length
      ? '<div class="index-grid">' + list.map(miniCard).join("") + "</div>"
      : '<div class="notice"><strong>' +
        (collectionTab === "collected"
          ? "Your album is empty"
          : "No favourites yet") +
        "</strong>" +
        (collectionTab === "collected"
          ? "Open mystery packs in the Arena."
          : "Tap the heart on a card to save it here.") +
        '<button class="primary" style="width:100%;margin-top:14px" data-action="deck">Explore deck</button></div>');
}
const effectiveness = Arena.effect;
function matchups(types) {
  let groups = {};
  for (const a of typeNames) {
    let n = effectiveness(a, types);
    if (n !== 1) (groups[n] ??= []).push(a);
  }
  return groups;
}
function fact(label, value) {
  return (
    '<div class="fact"><small>' +
    esc(label) +
    "</small><strong>" +
    esc(value ?? "Unknown") +
    "</strong></div>"
  );
}
function statRows(stats) {
  return (
    '<div class="sheet-section"><h3>Base stats · ' +
    stats.reduce((a, b) => a + b, 0) +
    "</h3>" +
    stats
      .map(
        (s, i) =>
          '<div class="stat-line"><span>' +
          STATS[i] +
          '</span><div class="stat-bar"><i style="width:' +
          Math.min((s / 255) * 100, 100) +
          '%"></i></div><strong>' +
          s +
          "</strong></div>",
      )
      .join("") +
    "</div>"
  );
}
function matchupRows(types) {
  let g = matchups(types);
  return (
    '<div class="sheet-section"><h3>Defensive type matchups</h3>' +
    Object.keys(g)
      .map(Number)
      .sort((a, b) => b - a)
      .map(
        (n) =>
          '<div style="margin-bottom:12px"><p class="muted" style="font-size:13px;margin:0 0 6px">' +
          (n > 1 ? "Weak to " : "Resists ") +
          n.toFixed(2).replace(/0$/, "") +
          '×</p><div class="type-row">' +
          g[n].map(typeChip).join("") +
          "</div></div>",
      )
      .join("") +
    '</div>'
  );
}
function openProfile(id) {
  const p = byId.get(id);
  if (!p) return;
  const theme = TYPES[p.types[0]];
  get("sheet").style.cssText =
    "--shade:" +
    theme[1] +
    ";--light:" +
    theme[2] +
    ";--hue:" +
    theme[0] +
    ";--second:" +
    TYPES[p.types.at(-1)][1];
  get("sheetContent").innerHTML =
    '<div class="sheet-body" id="profileBody"><div class="sheet-kicker">' +
    num(id) +
    " · " + Arena.region(id) +
    '</div><h2 class="sheet-title">' +
    esc(p.name) +
    "</h2>" +
    typeRow(p) +
    '<p class="summary" style="color:var(--muted);margin-top:10px">' +
    esc(summary(p)) +
    '</p><div class="card-actions" style="margin-top:15px"><button class="tab-btn" id="sheetFavorite" data-action="favorite" data-id="' +
    id +
    '">' +
    (favorites.has(id) ? "♥ Saved to favourites" : "♡ Add to favourites") +
    '</button><button class="tab-btn active" id="sheetCollect" data-action="collect" data-id="' +
    id +
    '">' +
    (collected.has(id) ? "✓ My index" : "Card shop") +
    '</button></div><div id="profileStats">' +
    statRows(p.stats) +
    matchupRows(p.types) +
    '</div>' + growth(p) + '</div>';
  const sheet = get("sheet");
  sheet.dataset.id = String(id);
  if (!sheet.open) {
    if (wide()) sheet.show();
    else sheet.showModal();
  }
  get("sheet").scrollTop = 0;
}
function growth(p) {
  const lv = Arena.level(player, p.id), xp = player.xp?.[p.id] || 0, first = p.id - p.stage;
  const family = [0, 1, 2].map((i) => byId.get(first + i)).filter(Boolean);
  const goal = lv * lv * 15;
  return `<div class="sheet-section"><h3>Growth · Level ${lv}</h3><p class="muted">${lv < 20 ? xp + " / " + goal + " XP to the next level" : "Maximum level"}. Battles give XP. Each level adds 3% to every stat.</p>
${evolveCard(p.id)}</div>
<div class="sheet-section"><h3>Battle moves</h3><div class="chip-list">${[moveName("strike", p.types[0]), moveName("skill", ...(collected.has(p.id) ? Arena.skillsOf(player, p.id).use : p.types.at(-1) + ":base").split(":")), moveName("burst", p.types[0])].map((n, i) => `<span class="data-chip">${["Strike", "Skill", "Burst"][i]} · ${n}</span>`).join("")}</div>${collected.has(p.id) ? `<button class="tab-btn active" style="margin-top:12px" data-cmd="dojo" data-val="${p.id}">Learn new skills</button>` : ""}</div>
<div class="sheet-section"><h3>Family</h3><div class="evolution-grid">${family.map((x) => `<button data-action="evolution" data-id="${x.id}">${picture(x, true)}<small>${num(x.id)}</small>${esc(x.name)}</button>`).join("")}</div></div>`;
}
function render() {
  if (page === "deck") renderDeck();
  else if (page === "index") renderIndex();
  else if (page === "collection") renderCollection();
  else renderPlay();
}
function action(e) {
  const b = e.target.closest("[data-action]");
  if (!b || b.disabled) return;
  const a = b.dataset.action,
    id = +b.dataset.id;
  switch (a) {
    case "deck":
      switchPage("deck");
      break;
    case "index":
      switchPage("index");
      break;
    case "next":
      navigateDeck(1);
      break;
    case "prev":
      navigateDeck(-1);
      break;
    case "playHere":
      route("play");
      break;
    case "detail":
      profileView();
      break;
    case "collect":
      toggleCollect(id);
      break;
    case "favorite":
      toggleFavorite(id);
      break;
    case "open-card":
      if (page === "index")
        deckIds = LUMES.filter(
          (p) =>
            (filter.type === "all" || p.types.includes(filter.type)) &&
            (filter.gen === "all" || gen(p.id) === +filter.gen),
        ).map((p) => p.id);
      else if (page === "collection")
        deckIds = LUMES.filter((p) =>
          (collectionTab === "collected" ? collected : favorites).has(p.id),
        ).map((p) => p.id);
      else deckIds = LUMES.map((p) => p.id);
      go(id);
      break;
    case "load-more":
      pageLimit += 60;
      renderIndexResults();
      break;
    case "collection-tab":
      collectionTab = b.dataset.tab;
      renderCollection();
      break;
    case "evolution":
      go(id, { reset: true });
      if (!wide()) openProfile(id);
      break;
  }
}
document.addEventListener("click", action);
document
  .querySelectorAll(".bottom-nav button")
  .forEach((b) =>
    b.addEventListener("click", () => switchPage(b.dataset.page)),
  );
get("random").addEventListener("click", randomDeck);
get("home").addEventListener("click", () => route("play"));
get("closeSheet").addEventListener("click", () => get("sheet").close());
get("sheet").addEventListener("click", (e) => {
  if (!wide() && e.target === get("sheet")) get("sheet").close();
});
document.addEventListener("keydown", (e) => {
  if (
    page !== "deck" ||
    get("drawer").open ||
    (!wide() && get("sheet").open) ||
    e.target.closest("button,input,select")
  )
    return;
  if (e.key === "ArrowDown" || e.key === "ArrowRight") {
    e.preventDefault();
    navigateDeck(1);
  } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
    e.preventDefault();
    navigateDeck(-1);
  }
});
get("menu").onclick = showMenu;
document.addEventListener(
  "touchstart",
  (e) => {
    const t = e.touches[0];
    if (!t || e.target.closest("#swipeCard")) {
      window.edgeStart = null;
      return;
    }
    window.edgeStart = [t.clientX, t.clientY];
  },
  { passive: true },
);
document.addEventListener(
  "touchend",
  (e) => {
    const t = e.changedTouches[0],
      a = window.edgeStart;
    if (!a || !t) return;
    window.edgeStart = null;
    const dx = t.clientX - a[0];
    if (Math.abs(dx) < 65 || Math.abs(dx) < Math.abs(t.clientY - a[1]) * 1.5)
      return;
    if (get("drawer").open && dx < 0) get("drawer").close();
    else if (get("sheet").open && !wide() && dx > 0) get("sheet").close();
    else if (page !== "deck" && dx > 0 && a[0] < 55 && !get("drawer").open)
      showMenu();
  },
  { passive: true },
);
get("dismiss").onclick = () => get("drawer").close();
get("games").onclick = () => route("play");
get("drawer").onclick = (e) => {
  if (e.target.dataset.route) route(e.target.dataset.route);
  else if (e.target === get("drawer")) e.target.close();
};
if (typeof matchMedia !== "undefined") {
  matchMedia("(min-width: 600px)").addEventListener("change", () => {
    if (page === "deck") {
      if (get("sheet").open) get("sheet").close();
      renderDeck();
    }
  });
}
if (
  "serviceWorker" in navigator &&
  window.isSecureContext &&
  location.hostname !== "appassets.androidplatform.net"
)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
