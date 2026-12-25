const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const dir = process.argv[2] || path.join(__dirname, "../app/src/main/assets");
const map = new Map(),
  storage = new Map();
function element(id) {
  if (!map.has(id))
    map.set(id, {
      id,
      value: "",
      innerHTML: "",
      textContent: "",
      dataset: {},
      style: {},
      open: false,
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {},
      setAttribute() {},
      removeAttribute() {},
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      },
    });
  return map.get(id);
}
const context = vm.createContext({
  console,
  Map,
  Set,
  Math,
  Number,
  Date,
  JSON,
  AbortController,
  fetch: async () => {
    throw Error("offline");
  },
  setInterval: () => 0,
  setTimeout: () => 0,
  clearTimeout() {},
  window: { scrollTo() {} },
  document: {
    documentElement: element("root"),
    querySelector: () => element("themeMeta"),
    getElementById: element,
    querySelectorAll: () => [],
    addEventListener() {},
  },
  navigator: {},
  location: { protocol: "https:", hostname: "appassets.androidplatform.net" },
  localStorage: {
    getItem: (key) => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value),
  },
  assert,
});
for (const file of ["creatures.js", "rules.js", "app.js", "battle.js", "workshop.js", "arena.js"])
  vm.runInContext(fs.readFileSync(path.join(dir, file), "utf8"), context);
(async () => {
  await vm.runInContext(
    `(async()=>{
  get("theme").onclick();assert.equal(load("theme"),"dark");get("theme").onclick();assert.equal(load("theme"),"light")
  assert.equal(LUMES.length,1025);assert.equal(new Set(LUMES.map(p=>p.id)).size,1025);
  assert.ok(LUMES.every((p,i)=>p.id===i+1&&p.name.length&&p.types.length&&p.types.every(t=>TYPES[t])&&p.stats.length===6&&p.stats.every(s=>Number.isInteger(s)&&s>=1&&s<=255)));
  assert.equal(new Set(LUMES.map(p=>p.name)).size,1025);assert.equal(byId.get(1).name,"Doltoo");
  assert.match(get("main").innerHTML,/Battle for Gold/);go(1);assert.match(get("main").innerHTML,/Doltoo/);navigateDeck(1);assert.equal(current,2);navigateDeck(-1);assert.equal(current,1);
  go(25);assert.match(get("main").innerHTML,new RegExp(byId.get(25).name));
  let initial=collected.size; toggleCollect(25);assert.equal(collected.size,initial)
  toggleFavorite(25);assert.ok(favorites.has(25))
  term.value=byId.get(25).name.toLowerCase();term.oninput();assert.match(get("suggest").innerHTML,new RegExp(byId.get(25).name))
  filter.query="#0025";assert.equal(LUMES.filter(matchIndex).length,1);assert.equal(LUMES.filter(matchIndex)[0].id,25);
  filter.query="";filter.gen="1";assert.equal(LUMES.filter(matchIndex).length,114);
  filter.gen="all";filter.type="volt";assert.ok(LUMES.filter(matchIndex).every(p=>p.types.includes("volt")));
  assert.equal(effectiveness("volt",["tide","gale"]),2.25);assert.equal(effectiveness("moss",["ember"]),0.7);
  switchPage("collection");assert.match(get("main").innerHTML,/My index/);
  switchPage("play")
  for(const kind of ["type","region","stat"]){
   await move({op:"ask",kind});assert.match(get("main").innerHTML,/portrait/)
   await move({op:"answer",answer:player.quiz.correct})
  }
  assert.equal(player.points,30)
  for(let i=0;i<12;i++){await move({op:"ask",kind:"type"});await move({op:"answer",answer:player.quiz.correct})}
  await move({op:"buy"});assert.equal(screen,"sealed");assert.match(get("main").innerHTML,/Tap to reveal/);screen="reward";renderPlay();assert.match(get("main").innerHTML,/Added to My index/);assert.equal(player.points,0);assert.equal(collected.size,initial+3);assert.equal(result.cards.length,3)
  const oldProgress=JSON.stringify(locals), oldCount=locals.length;
  const raw=decodeProgress(oldProgress);
  assert.equal(raw[0].trainer.name,"Rookie_2");
  const snapshot=progressText();
  const rows=decodeProgress(snapshot);
  assert.equal(JSON.stringify(rows[0].trainer.cards),JSON.stringify(player.cards));
  assert.equal(rows[0].trainer.points,player.points);
  assert.deepEqual([...rows[0].stars],[...favorites]);
  assert.throws(()=>decodeProgress('[{"name":"Bad","cards":{"5000":"Gold"}}]'));
  assert.throws(()=>decodeProgress('[{"name":"Bad","cards":{"2":"Bogus"}}]'));
  assert.equal(JSON.stringify(locals),oldProgress);
  restoreProgress(rows);
  assert.equal(locals.length,oldCount*2);
  assert.equal(JSON.stringify(locals.slice(0,oldCount)),oldProgress);
  assert.equal(JSON.parse(localStorage.getItem("typefolio.profiles")).length,locals.length);
  const old=decodeProgress('[{"name":"Older","cards":{"25":"Gold"},"points":7}]')[0].trainer;
  assert.equal(old.cards[25],"Gold");assert.equal(old.tower,1);assert.equal(old.custom.length,0);
  const made=JSON.stringify([{name:"Maker",cards:{1:"Classic"},custom:[{id:5001,name:"Zap",types:["volt"],role:"Swift",art:blank().art}],xp:{5001:90},tower:4}]);
  assert.equal(decodeProgress(made)[0].trainer.custom[0].name,"Zap");assert.equal(decodeProgress(made)[0].trainer.tower,4);
  assert.throws(()=>decodeProgress(made.replace("#ff8a5c","red;<b>")));
  assert.throws(()=>decodeProgress(made.replace("Zap","<img>")));
  const trained=JSON.stringify([{name:"Pupil",cards:{1:"Classic"},skills:{1:{known:[byId.get(1).types[0]+":drain"],use:byId.get(1).types[0]+":drain"}}}]);
  assert.equal(decodeProgress(trained)[0].trainer.skills[1].known.length,1);
  assert.throws(()=>decodeProgress(trained.replaceAll(":drain",":bogus")));
  panel("dojo");assert.match(get("main").innerHTML,/Skill Dojo/);
  go(1,{reset:true});openProfile(1);assert.match(get("sheetContent").innerHTML,/Base stats/);
  console.log("PASS: all 1,025 entries, offline stats, navigation, search/filters, collection, favourites, element matchups, backups, three quizzes and reward draw.");
 })()`,
    context,
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
