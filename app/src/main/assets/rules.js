const Arena = (() => {
  const { LUMES: list, BEATS: beats, REGIONS: regions, PARTS: parts, ROLES: roles, HUES: hues, cubes: model } =
    typeof module === "undefined" ? { LUMES, BEATS, REGIONS, PARTS, ROLES, HUES, cubes } : require("./creatures.js");
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const species = (id) => list[id - 1];
  const region = (id) => regions[Math.floor((id - 1) / 114)];
  const sum = (p) => p.stats.reduce((a, b) => a + b, 0);
  const today = () => Math.floor(Date.now() / 86400000);
  const types = Object.keys(beats);
  function check(ok, message = "Invalid move") {
    if (!ok) throw Error(message);
  }
  function create(name, ids = []) {
    check(
      typeof name === "string" && /^[a-zA-Z0-9_-]{2,16}$/.test(name),
      "Use 2–16 letters, digits, _ or -",
    );
    const s = {
      name,
      cards: {},
      points: 0,
      wins: 0,
      streak: 0,
      best: 0,
      correct: 0,
      played: 0,
      history: [],
      trades: 0,
      xp: {},
      tower: 1,
      custom: [],
      skills: {},
    };
    for (const id of ids) if (species(id)) s.cards[id] = "Classic";
    while (Object.keys(s.cards).length < 3) award(s);
    return s;
  }
  function missing(s) {
    return list.filter((p) => !s.cards[p.id]);
  }
  function award(s, tier = "Classic") {
    const p = pick(missing(s));
    check(p, "Index complete");
    s.cards[p.id] = tier;
    return p.id;
  }
  function log(s, msg) {
    s.history.unshift(msg);
    s.history.length = Math.min(6, s.history.length);
  }
  function question(kind) {
    const p = pick(list),
      stat = Math.floor(Math.random() * 6);
    if (kind === "stat") {
      const q = pick(list.filter((x) => x.stats[stat] !== p.stats[stat]));
      return {
        kind,
        id: p.id,
        stat,
        other: q.id,
        choices: [p.name, q.name],
        correct: p.stats[stat] > q.stats[stat] ? p.name : q.name,
      };
    }
    check(["region", "type"].includes(kind));
    const correct = kind === "type" ? p.types[0] : region(p.id);
    const pool =
      kind === "type"
        ? types
        : regions;
    const choices = [correct];
    while (choices.length < 4)
      choices.push(pick(pool.filter((t) => !choices.includes(t))));
    const j = Math.floor(Math.random() * 4);
    [choices[0], choices[j]] = [choices[j], choices[0]];
    return { kind, id: p.id, correct, choices };
  }
  function deduct(s, amount) {
    const cost = Math.min(s.points, amount);
    s.points -= cost;
    return cost;
  }
  // Saves made before battles, levels and workshops lack these fields.
  function upgrade(s) {
    s.xp ??= {};
    s.tower ??= 1;
    s.custom ??= [];
    s.skills ??= {};
    for (const c of s.custom) if (c.score === undefined) Object.assign(c, rate(c));
    return s;
  }
  const find = (s, id) => species(id) || s.custom?.find((c) => c.id === id);
  const owns = (s, id) => Number.isInteger(id) && !!(s.cards[id] || s.custom?.some((c) => c.id === id));
  const level = (s, id) => Math.min(20, 1 + Math.floor(Math.sqrt((s.xp?.[id] || 0) / 15)));
  const effect = (attack, defenders) =>
    defenders.reduce((m, d) => m * (beats[attack].includes(d) ? 1.5 : beats[d].includes(attack) ? 0.7 : 1), 1);
  // Learnable versions of the Skill move. `wait` is the recharge in rounds.
  const STYLES = {
    base: { level: 1, cost: 0, power: 30, wait: 3, energy: 20 },
    quick: { level: 2, cost: 60, power: 27, wait: 2, energy: 30, text: "Recharges faster and gives more energy" },
    drain: { level: 4, cost: 120, power: 26, wait: 3, energy: 20, heal: 0.5, text: "Heals you for half the damage" },
    break: { level: 6, cost: 180, power: 25, wait: 3, energy: 20, crack: 0.85, text: "Lowers enemy Armor and Ward by 15%" },
    heavy: { level: 8, cost: 260, power: 48, wait: 4, energy: 20, text: "Huge damage, slow recharge" },
  };
  // A skill is stored as "element:style". Base skills are always known.
  function skillsOf(s, id) {
    const p = find(s, id), saved = s.skills?.[id], base = p.types.at(-1) + ":base";
    return { all: p.types.flatMap((el) => Object.keys(STYLES).map((style) => el + ":" + style)), known: [...p.types.map((el) => el + ":base"), ...(saved?.known || [])], use: saved?.use || base };
  }
  // The earlier form stays in the index. The next form takes over its XP and skills.
  function evolution(s, id) {
    const p = species(id), next = p && s.cards[id] && p.stage < 2 ? species(id + 1) : null;
    if (!next) return {};
    const need = p.stage ? 8 : 5;
    const why = level(s, id) < need ? "Reach level " + need + " first" : (s.xp[next.id] || 0) >= s.xp[id] ? next.name + " is already as strong" : s.points < 100 ? "Earn 100 points first" : "";
    return { next, need, why };
  }
  const QUESTS = [
    { key: "win", need: 2, prize: 40, text: "Win 2 battles" },
    { key: "answer", need: 5, prize: 30, text: "Answer 5 questions correctly" },
    { key: "skill", need: 6, prize: 30, text: "Use 6 elemental skills" },
  ];
  function quests(s) {
    if (s.quests?.day !== today()) s.quests = { day: today(), count: {}, done: [] };
    return s.quests;
  }
  function bump(s, key, n = 1) {
    const q = quests(s);
    q.count[key] = (q.count[key] || 0) + n;
  }
  function fighter(p, lv, tier, boost = 1, skill = p.types.at(-1) + ":base") {
    const [el, style] = skill.split(":");
    const k = (1 + (lv - 1) * 0.03) * (tier === "Premium" ? 1.1 : tier === "Gold" ? 1.05 : 1) * boost;
    const stats = p.stats.map((v) => v * k), hp = Math.round(130 + stats[0] * 1.2);
    return { id: p.id, name: p.name, types: p.types, level: lv, stats, hp, max: hp, energy: 0, wait: 0, aura: null, skill: { el, style } };
  }
  function choose(f, foe) {
    if (f.energy >= 100) return "burst";
    if (foe.energy >= 100 && Math.random() < 0.6) return "guard";
    if (!f.wait) return "skill";
    return Math.random() < 0.12 ? "guard" : "strike";
  }
  // One round for both fighters. The client only animates the events this returns.
  function round(sides, moves) {
    const events = [];
    const note = (by, move, extra) =>
      events.push({ by, move, ...extra, hp: sides.map((f) => f.hp), energy: sides.map((f) => f.energy) });
    const gain = (f, n) => (f.energy = Math.min(100, f.energy + n));
    sides.forEach((f, i) => {
      if (f.wait) f.wait--;
      if (moves[i] === "guard") { gain(f, 35); note(i, "guard", { el: f.types[0] }); }
    });
    for (const i of sides[0].stats[5] >= sides[1].stats[5] ? [0, 1] : [1, 0]) {
      const f = sides[i], foe = sides[1 - i], move = moves[i];
      if (move === "guard" || f.hp <= 0) continue;
      const skill = f.skill || { el: f.types.at(-1), style: "base" }, style = STYLES[skill.style];
      const el = move === "skill" ? skill.el : f.types[0];
      const [a, d] = move === "strike" ? [1, 2] : [3, 4];
      const eff = effect(el, foe.types), fusion = !!foe.aura && foe.aura !== el, crit = Math.random() < 0.1;
      foe.aura = fusion ? null : el;
      const dmg = Math.max(1, Math.round(
        { strike: 19, skill: style.power, burst: 62 }[move] * (f.stats[a] / foe.stats[d]) ** 0.7 * eff *
        (fusion ? 1.4 : 1) * (crit ? 1.5 : 1) * (moves[1 - i] === "guard" ? 0.4 : 1) * (0.9 + Math.random() * 0.2)));
      foe.hp = Math.max(0, foe.hp - dmg);
      if (move === "burst") f.energy = 0;
      else gain(f, move === "strike" ? 30 : style.energy);
      const extra = {};
      if (move === "skill") {
        f.wait = style.wait;
        extra.style = skill.style;
        if (style.heal) {
          extra.heal = Math.min(f.max - f.hp, Math.round(dmg * style.heal));
          f.hp += extra.heal;
        }
        if (style.crack) for (const i of [2, 4]) foe.stats[i] *= style.crack;
      }
      gain(foe, 10);
      note(i, move, { el, dmg, eff, fusion, crit, ...extra });
    }
    return events;
  }
  // Pays both players once a battle ends. `diff` is positive when `s` won.
  function settle(s, diff, opponent, result, key, id) {
    let message = diff > 0 ? "Victory +25" : diff === 0 ? "Tie" : "Defeat";
    if (diff < 0) message += " −" + deduct(s, 10) + " pts";
    if (diff > 0) {
      s.points += 25;
      bump(s, "win");
      if (++s.wins % 5 === 0 && missing(s).length) {
        const tier = s.wins % 10 === 0 ? "Premium" : "Gold", won = award(s, tier);
        message += " · " + tier + " " + species(won).name;
        result[key] = won;
      }
    }
    learn(s, id, diff > 0 ? 30 : 10);
    log(s, message + " vs " + opponent);
  }
  function learn(s, id, n) {
    if (owns(s, id)) s.xp[id] = (s.xp[id] || 0) + n;
  }
  function duel(a, b, x, y) {
    const sides = [fighter(species(x), level(a, x), a.cards[x], 1, skillsOf(a, x).use), fighter(species(y), level(b, y), b.cards[y], 1, skillsOf(b, y).use)];
    const result = { x, y, sides: structuredClone(sides), events: [] };
    for (let i = 0; i < 40 && sides.every((f) => f.hp > 0); i++)
      result.events.push(...round(sides, [choose(sides[0], sides[1]), choose(sides[1], sides[0])]));
    const diff = sides[0].hp / sides[0].max - sides[1].hp / sides[1].max;
    settle(a, diff, b.name, result, "reward", x);
    settle(b, -diff, a.name, result, "otherReward", y);
    return result;
  }
  function finish(s, won, result) {
    const f = s.fight, id = f.sides[0].id;
    delete s.fight;
    Object.assign(result, { done: true, won, x: id, y: f.sides[1].id, tower: f.tower });
    if (!f.tower) return settle(s, won ? 1 : -1, "CPU", result, "reward", id);
    learn(s, id, won ? 40 : 10);
    if (!won) return log(s, "Sky Tower floor " + f.tower + " held");
    const pay = Math.min(100, 20 + f.tower * 2);
    s.points += pay;
    s.tower = f.tower + 1;
    bump(s, "win");
    let message = "Cleared floor " + f.tower + " +" + pay;
    if (f.tower % 5 === 0 && missing(s).length) {
      result.reward = award(s, "Gold");
      message += " · Gold " + species(result.reward).name;
    }
    log(s, message);
  }
  const FEE = 200;
  // The CPU judge. The same design always gets the same score.
  function judge({ types: [main], art }) {
    const rgb = art.colors.map((c) => c.slice(1).match(/../g).map((v) => parseInt(v, 16)));
    const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
    const contrast = (gap(rgb[0], rgb[1]) + gap(rgb[0], rgb[2]) + gap(rgb[1], rgb[2])) / 3;
    const [r, g, b] = rgb[0], hi = Math.max(r, g, b), span = hi - Math.min(r, g, b);
    const hue = !span ? null : 60 * (hi === r ? (g - b) / span : hi === g ? 2 + (b - r) / span : 4 + (r - g) / span);
    const off = hue === null ? 180 : Math.abs(((hue - hues[main] + 540) % 360) - 180);
    const cells = new Set([...model({ ...art, paint: {} }).keys()].map((k) => (k % 32) + "," + ((k >> 5) % 32)));
    const painted = Object.keys(art.paint).filter((k) => cells.has(k)).length;
    return {
      Parts: ["ears", "tail", "back", "mark"].filter((k) => art[k]).length * 6,
      Paint: Math.round(Math.min(1, painted / 24) * 26),
      Contrast: Math.round(Math.min(1, contrast / 190) * 30),
      Element: Math.round(Math.max(0, Math.min(1, (100 - off) / 75)) * 20),
    };
  }
  function rate(c) {
    const score = Object.values(judge(c)).reduce((a, b) => a + b);
    return { score, tier: score >= 85 ? "Premium" : score >= 60 ? "Gold" : "Classic" };
  }
  const custom = (s, id) => s.custom.find((c) => c.id === id);
  // Takes a creation out of a save together with its training.
  function release(s, id) {
    check(s.fight?.sides[0].id !== id, "Finish your battle first");
    const pack = { made: custom(s, id), xp: s.xp[id], skills: s.skills[id] };
    s.custom = s.custom.filter((c) => c.id !== id);
    delete s.xp[id];
    delete s.skills[id];
    return pack;
  }
  function adopt(s, { made, xp, skills }) {
    const id = Math.max(5000, ...s.custom.map((c) => c.id)) + 1;
    s.custom.push({ ...made, id });
    if (xp) s.xp[id] = xp;
    if (skills) s.skills[id] = skills;
    return id;
  }
  // Both sides must gain something new, and a workshop holds 12 creations.
  function canSwap(a, b, x, y) {
    upgrade(a);
    upgrade(b);
    const mine = custom(a, x), theirs = custom(b, y);
    const card = (from, to, id) => from.cards[id] === "Classic" && !to.cards[id];
    return (mine ? b.custom.length - !!theirs < 12 : card(a, b, x)) && (theirs ? a.custom.length - !!mine < 12 : card(b, a, y));
  }
  const color = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
  // Accepts only known fields: this also runs on pasted backups.
  function design(c) {
    check(typeof c?.name === "string" && /^[a-zA-Z0-9_-]{2,16}$/.test(c.name), "Name needs 2–16 letters, digits, _ or -");
    check(Array.isArray(c.types) && [1, 2].includes(c.types.length) && c.types.every((t) => types.includes(t)) && c.types[0] !== c.types[1], "Choose valid elements");
    check(Object.hasOwn(roles, c.role), "Choose a role");
    const art = { size: 1 };
    for (const [k, names] of Object.entries(parts)) {
      check(Number.isInteger(c.art?.[k]) && c.art[k] >= 0 && c.art[k] < names.length, "Choose valid parts");
      art[k] = c.art[k];
    }
    check(Array.isArray(c.art.colors) && c.art.colors.length === 3 && c.art.colors.every(color), "Choose three colors");
    art.colors = [...c.art.colors];
    const paint = Object.entries(c.art.paint || {});
    check(paint.length <= 340 && paint.every(([k, v]) => /^\d{1,2},\d{1,2}$/.test(k) && color(v)), "Invalid paint");
    art.paint = Object.fromEntries(paint);
    const made = { name: c.name, types: [...c.types], role: c.role, stats: [...roles[c.role]], art };
    if (c.by !== undefined) {
      check(typeof c.by === "string" && /^[a-zA-Z0-9_-]{2,16}$/.test(c.by), "Invalid creator");
      made.by = c.by;
    }
    return { ...made, ...rate(made) };
  }
  function play(s, m) {
    const { op, id } = m;
    upgrade(s);
    if (op === "act") {
      const f = s.fight, mine = f?.sides[0];
      check(f, "Battle over");
      check(["strike", "skill", "guard", "burst"].includes(m.move), "Choose a move");
      check(m.move !== "skill" || !mine.wait, "Skill is recharging");
      check(m.move !== "burst" || mine.energy >= 100, "Burst needs full energy");
      if (m.move === "skill") bump(s, "skill");
      const events = round(f.sides, [m.move, choose(f.sides[1], mine)]);
      const result = { events, sides: f.sides };
      if (f.sides.some((v) => v.hp <= 0)) finish(s, mine.hp > 0, result);
      return result;
    }
    if (op === "flee") {
      check(s.fight, "Battle over");
      const result = { events: [], sides: s.fight.sides };
      finish(s, false, result);
      return result;
    }
    if (op === "quest") {
      const q = QUESTS.find((v) => v.key === m.kind), state = quests(s);
      check(q && (state.count[q.key] || 0) >= q.need && !state.done.includes(q.key), "Quest not ready");
      state.done.push(q.key);
      s.points += q.prize;
      log(s, "Quest complete +" + q.prize);
      return;
    }
    if (op === "craft") {
      check(s.custom.length < 12, "Workshop is full. Remove a creature first.");
      const made = design({ ...m.lume, by: s.name }), learn = m.learn || [];
      const options = made.types.flatMap((el) => Object.keys(STYLES).filter((k) => k !== "base").map((k) => el + ":" + k));
      check(Array.isArray(learn) && new Set(learn).size === learn.length && learn.every((k) => options.includes(k)), "Choose valid skills");
      const cost = FEE + learn.reduce((n, k) => n + STYLES[k.split(":")[1]].cost, 0);
      check(s.points >= cost, "You need " + cost + " points");
      s.points -= cost;
      // One prize a day, so repeating a good design cannot farm points.
      const prize = s.judged === today() ? 0 : made.score * 2;
      if (prize) s.judged = today();
      s.points += prize;
      const id = adopt(s, { made, skills: learn.length ? { known: [...learn], use: learn[0] } : undefined });
      log(s, "Created " + made.name + " −" + cost + " · Judge " + made.score + "/100" + (prize ? " +" + prize : ""));
      return { made: id, marks: judge(made), prize, cost };
    }
    if (op === "scrap") {
      check(!s.fight, "Finish your battle first");
      check(s.custom.some((c) => c.id === id), "Creature not found");
      s.custom = s.custom.filter((c) => c.id !== id);
      delete s.xp[id];
      delete s.skills[id];
      return;
    }
    if (op === "learn" || op === "equip") {
      check(owns(s, id), "Select an owned creature");
      const { all, known, use } = skillsOf(s, id), style = STYLES[String(m.skill).split(":")[1]];
      check(all.includes(m.skill), "This creature cannot use that skill");
      if (op === "learn") {
        check(!known.includes(m.skill), "Already learned");
        check(level(s, id) >= style.level, "Reach level " + style.level + " first");
        check(s.points >= style.cost, "Earn more points first");
        s.points -= style.cost;
        log(s, find(s, id).name + " learned a new skill −" + style.cost);
      } else check(known.includes(m.skill), "Learn this skill first");
      const saved = (s.skills[id] ??= { known: [], use });
      if (op === "learn") saved.known.push(m.skill);
      saved.use = m.skill;
      return;
    }
    if (op === "ascend") {
      const { next, why } = evolution(s, id);
      check(next, "This creature is fully grown");
      check(!why, why);
      s.points -= 100;
      s.cards[next.id] ??= s.cards[id];
      s.xp[next.id] = Math.max(s.xp[next.id] || 0, s.xp[id]);
      const from = s.skills[id];
      if (from) {
        const known = [...new Set([...from.known, ...(s.skills[next.id]?.known || [])])];
        s.skills[next.id] = { known, use: from.use };
      }
      log(s, species(id).name + " evolved into " + next.name + " −100");
      return { card: next.id, from: id };
    }
    if (op === "ask") {
      s.quiz = question(m.kind);
      return;
    }
    if (op === "answer") {
      const q = s.quiz;
      check(q && q.choices.includes(m.answer), "Question expired");
      delete s.quiz;
      s.played++;
      if (q.correct === m.answer) {
        s.points += 10;
        s.correct++;
        s.best = Math.max(s.best, ++s.streak);
        bump(s, "answer");
      } else {
        s.streak = 0;
        const cost = deduct(s, 5);
        log(s, "Wrong answer −" + cost + " pts");
        return { ...q, answer: m.answer, cost };
      }
      return { ...q, answer: m.answer };
    }
    if (op === "checkin") {
      const day = today();
      check(s.daily === undefined || s.daily < day, "Already claimed today");
      s.daily = day;
      s.points += 5;
      log(s, "Daily check-in +5");
      return;
    }
    if (op === "choose") {
      check(
        Number.isInteger(id) && species(id) && !s.cards[id],
        "Choose a missing species",
      );
      check(s.points >= 450, "Earn more points first");
      s.cards[id] = "Classic";
      s.points -= 450;
      log(s, "Selected " + species(id).name + " −450");
      return { card: id };
    }
    if (op === "buy") {
      const price = m.premium ? 500 : 150;
      check(s.points >= price, "Earn more points first");
      const tier = m.premium ? "Premium" : "Classic";
      const count = m.premium ? 2 : 3;
      check(missing(s).length >= count, "Too few missing cards for this pack");
      const cards = Array.from({ length: count }, () => award(s, tier));
      s.points -= price;
      log(s, tier + " · " + count + " cards −" + price + " pts");
      return { card: cards[0], cards };
    }
    if (op === "backout") {
      check(s.cpu?.mode === "trade", "No trade to decline");
      delete s.cpu;
      delete s.tradeOffer;
      const cost = deduct(s, 2);
      log(s, "Trade declined · kept your card −" + cost + " pts");
      return { cost };
    }
    if (op === "offer") {
      check(["battle", "trade", "tower"].includes(m.mode));
      check(m.mode === "trade" || !s.fight, "Finish your battle first");
      if (s.cpu?.mode === "trade") s.tradeOffer = s.cpu;
      if (m.mode === "trade" && s.tradeOffer && !s.cards[s.tradeOffer.id]) {
        s.cpu = s.tradeOffer;
        return;
      }
      if (m.mode === "tower") {
        const boss = s.tower % 5 === 0;
        const stage = Math.min(2, (s.tower > 5) + (s.tower > 15) + boss);
        s.cpu = { mode: "tower", id: ((s.tower * 97) % 341) * 3 + stage + 1 };
        return;
      }
      const best = Math.max(...Object.keys(s.cards).map((k) => sum(species(+k))));
      s.cpu = {
        mode: m.mode,
        id: pick(m.mode === "battle" ? list.filter((p) => Math.abs(sum(p) - best) < 45) : missing(s))?.id,
      };
      check(s.cpu.id, "Index complete");
      return;
    }
    check(owns(s, id), "Select an owned card");
    const cpu = s.cpu;
    check(cpu && cpu.mode === op, "Get a new matchup");
    if (op === "battle" || op === "tower") {
      check(!s.fight, "Finish your battle first");
      delete s.cpu;
      const floor = op === "tower" ? s.tower : 0, lv = level(s, id);
      s.fight = {
        tower: floor,
        sides: [
          fighter(find(s, id), lv, s.cards[id] || find(s, id).tier, 1, skillsOf(s, id).use),
          fighter(species(cpu.id), floor ? Math.min(20, 1 + Math.floor(floor * 0.6)) : lv, "", floor % 5 === 0 && floor ? 1.15 : floor > 32 ? 1 + (floor - 32) * 0.015 : 1),
        ],
      };
      return;
    }
    check(
      op === "trade" && (s.cards[id] === "Classic" || custom(s, id)) && !s.cards[cpu.id],
      "Trade Classic cards or your creations",
    );
    check(s.fight?.sides[0].id !== id, "Finish your battle first");
    delete s.cpu;
    const gone = find(s, id).name;
    if (custom(s, id)) release(s, id);
    delete s.tradeOffer;
    delete s.cards[id];
    s.cards[cpu.id] = "Classic";
    log(
      s,
      "Traded " +
        gone +
        " for " +
        species(cpu.id).name +
        " −" + deduct(s, 5) + " pts",
    );
    return { card: cpu.id };
  }
  function resolve(a, b, invite, y) {
    const { id: x, mode } = invite;
    upgrade(a);
    upgrade(b);
    if (mode === "battle") {
      check(Number.isInteger(x) && Number.isInteger(y) && a.cards[x] && b.cards[y], "Card unavailable");
      return duel(a, b, x, y);
    }
    check(mode === "trade" && Number.isInteger(x) && Number.isInteger(y) && canSwap(a, b, x, y), "Choose different, unowned Classic cards or creations");
    const names = [find(a, x).name, find(b, y).name];
    for (const [s, id] of [[a, x], [b, y]]) check(s.fight?.sides[0].id !== id, "Finish the current battle first");
    const packs = [[a, x], [b, y]].map(([s, id]) => {
      if (custom(s, id)) return release(s, id);
      delete s.cards[id];
      return { card: id };
    });
    const take = (s, pack) => {
      if (pack.made) return adopt(s, pack);
      s.cards[pack.card] = "Classic";
      return pack.card;
    };
    take(a, packs[1]);
    const received = take(b, packs[0]);
    log(a, "Received " + names[1] + " for " + names[0] + " −" + deduct(a, 5) + " pts");
    log(b, "Received " + names[0] + " for " + names[1] + " −" + deduct(b, 5) + " pts");
    return { card: received };
  }
  return { create, play, resolve, check, upgrade, design, level, effect, quests, skillsOf, STYLES, evolution, canSwap, find, judge, FEE, region, QUESTS };
})();
if (typeof module !== "undefined") module.exports = Arena;
