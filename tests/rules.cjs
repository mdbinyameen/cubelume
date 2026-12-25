const assert = require("node:assert/strict");
const { create, play, resolve, level } = require("../app/src/main/assets/rules.js");
const { LUMES, BEATS } = require("../app/src/main/assets/creatures.js");
const s = create("Rookie", [1, 2, 3]);
assert.throws(() => play(s, { op: "buy" }));
s.points = 50;
for (let i = 0; i < 4; i++) {
  play(s, { op: "offer", mode: "trade" });
  const id = +Object.keys(s.cards)[0];
  play(s, { op: "trade", id });
  assert.ok(!s.cards[id]);
  assert.throws(() => play(s, { op: "trade", id }));
}
assert.equal(s.points, 30);
const strong = LUMES.reduce((a, b) => (b.stats.reduce((x, y) => x + y) > a.stats.reduce((x, y) => x + y) ? b : a)).id;
const weak = LUMES.reduce((a, b) => (b.stats.reduce((x, y) => x + y) < a.stats.reduce((x, y) => x + y) ? b : a)).id;
const a = create("Alpha", [strong, 1, 2]),
  b = create("Bravo", [weak, 3, 5]);
a.xp[strong] = 5415;
function beat(n) {
  const goal = a.wins + n;
  while (a.wins < goal) {
    const { events, sides } = resolve(a, b, { id: strong, mode: "battle" }, weak);
    assert.ok(events.length && sides.every((f) => f.hp === f.max));
  }
}
beat(10);
a.points = 250;
assert.ok(Object.values(a.cards).includes("Gold"));
assert.ok(Object.values(a.cards).includes("Premium"));
assert.throws(() => play(a, { op: "buy", premium: true }));
a.points = 500;
const { card } = play(a, { op: "buy", premium: true });
assert.equal(a.cards[card], "Premium");
assert.equal(a.points, 0);
assert.throws(() => resolve(a, b, { id: card, mode: "trade" }, 3));
console.log(
  "PASS: trade costs, replay rejection, battle milestones, premium pack",
);
const buyer = create("Buyer", [1, 2, 3]);
play(buyer, { op: "checkin" });
assert.equal(buyer.points, 5);
assert.throws(() => play(buyer, { op: "checkin" }));
buyer.daily--;
play(buyer, { op: "checkin" });
assert.equal(buyer.points, 10);
assert.throws(() => play(buyer, { op: "choose", id: 25 }));
buyer.points = 900;
for (const id of [0, -1, 1, "25", 1026])
  assert.throws(() => play(buyer, { op: "choose", id }));
assert.equal(play(buyer, { op: "choose", id: 25 }).card, 25);
assert.equal(buyer.cards[25], "Classic");
assert.throws(() => play(buyer, { op: "choose", id: 25 }));
assert.equal(buyer.points, 450);
console.log(
  "PASS: daily reset, duplicate and price protections, targeted purchase",
);

const p = create("Tester", [1, 2, 3]);
p.points = 675;
for (const premium of [false, true]) {
  const { cards } = play(p, {op:"buy", premium});
  assert.equal(new Set(cards).size, premium ? 2 : 3);
  assert.ok(cards.every(id => p.cards[id] === (premium ? "Premium" : "Classic")));
}
assert.equal(Object.keys(p.cards).length, 8);
assert.equal(p.points, 25);
play(p, {op:"ask", kind:"type"});
play(p, {op:"answer", answer:p.quiz.choices.find(v => v !== p.quiz.correct)});
assert.equal(p.points, 20);
play(p, {op:"offer", mode:"trade"});
const offered = p.cpu.id;
play(p, {op:"offer", mode:"battle"});
play(p, {op:"offer", mode:"trade"});
assert.equal(p.cpu.id, offered);
const before = {...p.cards};
play(p, {op:"backout"});
assert.deepEqual(p.cards, before);
assert.equal(p.points, 18);
assert.throws(() => play(p, {op:"backout"}));
const loser = create("Bravo2", [weak, 3, 5]);
loser.points = 13;
for (const balance of [3, 0]) {
  play(loser, { op: "offer", mode: "battle" });
  play(loser, { op: "battle", id: weak });
  assert.throws(() => play(loser, { op: "offer", mode: "tower" }));
  assert.throws(() => play(loser, { op: "act", move: "burst" }));
  assert.equal(play(loser, { op: "flee" }).won, false);
  assert.equal(loser.points, balance);
}
const other = create("Other", [4,5,6]);
other.points = 7;
const first = create("First", [1,2,3]);
first.points = 9;
resolve(first, other, {mode:"trade",id:1}, 4);
assert.equal(other.points,2);
assert.equal(first.points,4);
for(let i=1;i<=1024;i++) p.cards[i]="Classic";
p.points=500;
assert.throws(()=>play(p,{op:"buy",premium:true}));
assert.equal(p.points,500);
assert.equal(p.cards[1025],undefined);

// Every element has two strengths and two weaknesses.
for (const el of Object.keys(BEATS)) assert.equal(Object.values(BEATS).filter((v) => v.includes(el)).length, 2);

const hero = create("Hero", [strong, 2, 3]);
hero.xp[strong] = 5415;
assert.equal(level(hero, strong), 20);
assert.throws(() => play(hero, { op: "quest", kind: "win" }));
for (let i = 0; hero.tower < 6; i++) {
  assert.ok(i < 100);
  play(hero, { op: "offer", mode: "tower" });
  play(hero, { op: "tower", id: strong });
  let out;
  do {
    const f = hero.fight.sides[0];
    out = play(hero, { op: "act", move: f.energy >= 100 ? "burst" : f.wait ? "strike" : "skill" });
  } while (!out.done);
  assert.equal(hero.fight, undefined);
}
assert.ok(Object.values(hero.cards).includes("Gold"));
const purse = hero.points;
play(hero, { op: "quest", kind: "win" });
assert.equal(hero.points, purse + 40);
assert.throws(() => play(hero, { op: "quest", kind: "win" }));

const grower = create("Grower", [1, 5, 9]);
grower.points = 100;
assert.throws(() => play(grower, { op: "ascend", id: 1 }));
grower.xp[1] = 240;
assert.equal(play(grower, { op: "ascend", id: 1 }).card, 2);
assert.equal(grower.points, 0);
assert.equal(level(grower, 2), 5);
assert.ok(grower.cards[1]);
grower.points = 500;
assert.throws(() => play(grower, { op: "ascend", id: 1 }));
assert.throws(() => play(grower, { op: "ascend", id: 2 }));
grower.xp[2] = 15 * 49;
const drain = LUMES[1].types[0] + ":drain";
play(grower, { op: "learn", id: 2, skill: drain });
play(grower, { op: "ascend", id: 2 });
assert.equal(level(grower, 3), 8);
assert.equal(grower.skills[3].use, drain);
assert.throws(() => play(grower, { op: "ascend", id: 3 }));
assert.throws(() => play(grower, { op: "ascend", id: 9 }));

const pupil = create("Pupil", [1, 5, 9]), own = LUMES[0].types[0], foreign = Object.keys(BEATS).find((t) => !LUMES[0].types.includes(t));
pupil.points = 500;
const learn = (skill, op = "learn") => play(pupil, { op, id: 1, skill });
assert.throws(() => learn(own + ":quick"));
pupil.xp[1] = 15 * 49;
assert.throws(() => learn(foreign + ":quick"));
assert.throws(() => learn(own + ":drain", "equip"));
assert.throws(() => learn(own + ":constructor"));
learn(own + ":heavy");
learn(own + ":drain");
assert.equal(pupil.points, 120);
assert.throws(() => learn(own + ":drain"));
play(pupil, { op: "offer", mode: "battle" });
play(pupil, { op: "battle", id: 1 });
const me = pupil.fight.sides[0];
assert.deepEqual(me.skill, { el: own, style: "drain" });
me.hp = 100;
me.stats[5] = 999;
const cast = play(pupil, { op: "act", move: "skill" }).events.find((e) => e.by === 0);
assert.ok(cast.heal > 0 && cast.hp[0] === 100 + cast.heal);

const lume = { name: "Boxy", types: ["volt", "moss"], role: "Swift", stats: [999, 999, 999, 999, 999, 999], art: { plan: 1, ears: 1, tail: 1, back: 1, mark: 1, eyes: 1, colors: ["#ffffff", "#000000", "#ff00ff"], paint: { "8,8": "#123456" } } };
grower.points = 319;
assert.throws(() => play(grower, { op: "craft", lume, learn: ["volt:drain"] }));
grower.points = 320;
assert.throws(() => play(grower, { op: "craft", lume, learn: ["tide:drain"] }));
assert.throws(() => play(grower, { op: "craft", lume, learn: ["volt:drain", "volt:drain"] }));
assert.throws(() => play(grower, { op: "craft", lume, learn: ["volt:base"] }));
assert.equal(grower.points, 320);
const { made, prize, marks } = play(grower, { op: "craft", lume, learn: ["volt:drain"] });
const score = Object.values(marks).reduce((a, b) => a + b);
assert.ok(score > 0 && score <= 100);
assert.equal(prize, score * 2);
assert.equal(grower.points, prize);
assert.equal(grower.custom[0].score, score);
assert.equal(grower.skills[made].use, "volt:drain");
assert.equal(grower.custom[0].stats[0], 55);
play(grower, { op: "offer", mode: "battle" });
play(grower, { op: "battle", id: made });
assert.throws(() => play(grower, { op: "scrap", id: made }));
play(grower, { op: "flee" });
play(grower, { op: "scrap", id: made });
assert.equal(grower.custom.length, 0);
grower.points = 1000;
assert.equal(play(grower, { op: "craft", lume: { ...lume, score: 100, tier: "Premium" } }).prize, 0);
assert.equal(grower.points, 800);
assert.equal(grower.custom[0].score, score);

// Creations trade with their training, and ids never clash between players.
const buddy = create("Buddy", [20, 21, 22]);
buddy.points = 400;
const theirs = play(buddy, { op: "craft", lume: { ...lume, name: "Rival" } }).made, ours = grower.custom[0].id;
assert.equal(theirs, ours);
grower.xp[ours] = 240;
resolve(grower, buddy, { mode: "trade", id: ours }, 20);
assert.equal(grower.custom.length, 0);
assert.equal(grower.cards[20], "Classic");
const moved = buddy.custom.find((c) => c.name === "Boxy");
assert.equal(moved.by, "Grower");
assert.equal(level(buddy, moved.id), 5);
assert.notEqual(moved.id, theirs);
while (buddy.custom.length < 12) buddy.custom.push({ ...moved, id: 6000 + buddy.custom.length });
grower.custom.push({ ...moved, id: 5001 });
assert.throws(() => resolve(grower, buddy, { mode: "trade", id: 5001 }, 21));
resolve(grower, buddy, { mode: "trade", id: 5001 }, theirs);
assert.equal(grower.custom[0].name, "Rival");
play(grower, { op: "offer", mode: "trade" });
const wanted = grower.cpu.id;
play(grower, { op: "trade", id: grower.custom[0].id });
assert.equal(grower.custom.length, 0);
assert.equal(grower.cards[wanted], "Classic");
grower.points = 5000;
for (const bad of [{ name: "<b>" }, { types: ["fire"] }, { role: "constructor" }, { art: { ...lume.art, plan: 99 } }, { art: { ...lume.art, colors: ["red", "#000000", "#000000"] } }])
  assert.throws(() => play(grower, { op: "craft", lume: { ...lume, ...bad } }));
console.log("PASS: battle engine, tower, quests, growth and workshop validation");
