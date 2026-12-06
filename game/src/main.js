// WordStorm — a falling-words typing game.
// Words rain from the storm clouds; type one and press Enter to zap it
// with lightning before it crosses the danger line at the bottom.

const WORDS = [
  "storm", "cloud", "rain", "thunder", "flash", "wind", "sky", "moon",
  "star", "comet", "orbit", "rocket", "planet", "galaxy", "nebula",
  "puzzle", "riddle", "quest", "magic", "wizard", "dragon", "castle",
  "knight", "sword", "shield", "treasure", "jungle", "ocean", "island",
  "volcano", "desert", "forest", "river", "mountain", "valley", "harbor",
  "lantern", "compass", "anchor", "sailor", "pirate", "monkey", "tiger",
  "falcon", "otter", "badger", "willow", "maple", "cedar", "amber",
  "velvet", "copper", "silver", "golden", "crystal", "shadow", "mirror",
  "window", "garden", "market", "bridge", "tower", "tunnel", "engine",
  "circuit", "robot", "laser", "pixel", "vector", "matrix", "cipher",
  "breeze", "frost", "ember", "quill", "harbor lights", "midnight",
  "avalanche", "kaleidoscope", "thunderstorm", "constellation",
  "extraordinary", "labyrinth", "quicksilver", "moonlight", "starlight",
  "waterfall", "adventure", "discovery", "invention", "symphony",
];

const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");
let seed = Number(params.get("seed") || "1") >>> 0;

// Small deterministic RNG so ?seed= and the screenshot modes are stable.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(seed || 1);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

const field = document.getElementById("field");
const typebox = document.getElementById("typebox");
const scoreEl = document.getElementById("score");
const comboEl = document.getElementById("combo");
const levelEl = document.getElementById("level");
const livesEl = document.getElementById("lives");
const hud = document.getElementById("hud");
const ground = document.getElementById("ground");
const flash = document.getElementById("flash");
const status = document.getElementById("status");
const startPanel = document.getElementById("startPanel");
const endPanel = document.getElementById("endPanel");

// Decorative sky: stars and slow clouds, placed with the seeded RNG.
(function decorate() {
  const sky = document.getElementById("sky");
  for (let i = 0; i < 70; i++) {
    const s = document.createElement("div");
    s.className = "star";
    const size = 1 + rng() * 2.2;
    s.style.width = s.style.height = size + "px";
    s.style.left = rng() * 100 + "vw";
    s.style.top = rng() * 55 + "vh";
    sky.appendChild(s);
  }
  for (let i = 0; i < 6; i++) {
    const c = document.createElement("div");
    c.className = "cloud";
    c.style.width = 140 + rng() * 220 + "px";
    c.style.height = 34 + rng() * 30 + "px";
    c.style.left = rng() * 90 + "vw";
    c.style.top = 4 + rng() * 22 + "vh";
    sky.appendChild(c);
  }
})();

let audioCtx = null;
function beep(freq, ms, type = "square", gain = 0.05) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = gain;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + ms / 1000);
  } catch { /* sound is a bonus, never a blocker */ }
}

const state = {
  playing: false, paused: false,
  score: 0, combo: 0, bestCombo: 0, zapped: 0,
  lives: 3, level: 1, sinceSpawn: 0, lastTime: 0,
  words: [], // {el, text, x, y, speed, gold}
};

function spawnWord() {
  const text = pick(WORDS);
  const el = document.createElement("div");
  const gold = rng() < 0.14;
  el.className = "word" + (gold ? " gold" : "");
  el.textContent = gold ? "★ " + text : text;
  const x = 2 + rng() * 86;
  el.style.left = x + "vw";
  el.style.top = "-48px";
  field.appendChild(el);
  const base = 34 + state.level * 7 + rng() * 26; // px per second
  state.words.push({ el, text, x, y: -48, speed: base, gold });
}

function updateHud() {
  scoreEl.textContent = String(state.score);
  levelEl.textContent = String(state.level);
  livesEl.textContent = "❤".repeat(state.lives) + "🖤".repeat(Math.max(0, 3 - state.lives));
  comboEl.textContent = state.combo >= 3 ? "🔥 combo ×" + Math.min(5, 1 + Math.floor(state.combo / 4)) : "";
}

function zapEffect(w) {
  const bolt = document.createElement("div");
  bolt.className = "bolt";
  bolt.textContent = "⚡";
  bolt.style.left = w.el.style.left;
  bolt.style.top = w.y + "px";
  field.appendChild(bolt);
  setTimeout(() => bolt.remove(), 220);
  flash.style.opacity = "0.55";
  setTimeout(() => (flash.style.opacity = "0"), 70);
}

function removeWord(w) {
  w.el.remove();
  state.words = state.words.filter((o) => o !== w);
}

function zapWord(text) {
  const t = text.trim().toLowerCase();
  if (!t) return false;
  // Zap the lowest matching word (the most dangerous one).
  const matches = state.words.filter((w) => w.text.toLowerCase() === t);
  if (!matches.length) return false;
  matches.sort((a, b) => b.y - a.y);
  const w = matches[0];
  zapEffect(w);
  removeWord(w);
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  state.zapped += 1;
  const mult = Math.min(5, 1 + Math.floor(state.combo / 4));
  const gained = w.text.replace(/\s/g, "").length * 10 * (w.gold ? 3 : 1) * mult;
  state.score += gained;
  state.level = 1 + Math.floor(state.zapped / 10);
  beep(w.gold ? 880 : 620, 70);
  status.textContent = "Zapped " + w.text + " for " + gained + " points.";
  updateHud();
  return true;
}

function missWord(w) {
  removeWord(w);
  state.combo = 0;
  state.lives -= 1;
  beep(140, 220, "sawtooth", 0.07);
  document.body.style.transform = "translateX(4px)";
  setTimeout(() => (document.body.style.transform = ""), 90);
  status.textContent = "The word " + w.text + " crashed through!";
  updateHud();
  if (state.lives <= 0) gameOver();
}

function gameOver() {
  state.playing = false;
  document.getElementById("finalScore").textContent = "You scored " + state.score + " points";
  document.getElementById("finalStats").textContent =
    "Words zapped: " + state.zapped + " · Best combo: " + state.bestCombo +
    " · Level reached: " + state.level + ". The storm thanks you for playing!";
  endPanel.classList.remove("hidden");
  status.textContent = "Game over. Score " + state.score + ".";
}

function startGame() {
  for (const w of [...state.words]) removeWord(w);
  Object.assign(state, { playing: true, paused: false, score: 0, combo: 0, bestCombo: 0, zapped: 0, lives: 3, level: 1, sinceSpawn: 0 });
  rng = mulberry32((seed || 1) + state.score + 7);
  startPanel.classList.add("hidden");
  endPanel.classList.add("hidden");
  hud.classList.remove("hidden");
  ground.classList.remove("hidden");
  updateHud();
  typebox.value = "";
  typebox.focus();
  state.lastTime = performance.now();
  requestAnimationFrame(tick);
}

function tick(now) {
  if (!state.playing) return;
  const dt = Math.min(0.05, (now - state.lastTime) / 1000);
  state.lastTime = now;
  if (!state.paused) {
    state.sinceSpawn += dt;
    const interval = Math.max(0.55, 1.5 - state.level * 0.11);
    if (state.sinceSpawn >= interval) { state.sinceSpawn = 0; spawnWord(); }
    const floorY = window.innerHeight - 130;
    for (const w of [...state.words]) {
      w.y += w.speed * dt;
      w.el.style.top = w.y + "px";
      if (w.y >= floorY) missWord(w);
    }
  }
  if (state.playing) requestAnimationFrame(tick);
}

typebox.addEventListener("keydown", (e) => {
  // Enter or Space both fire the lightning — Space is faster mid-flow.
  if (e.key === "Enter" || e.key === " ") {
    if (state.playing) {
      if (zapWord(typebox.value)) { typebox.value = ""; e.preventDefault(); }
    } else if (e.key === "Enter") startGame();
  }
});
typebox.addEventListener("input", () => {
  const t = typebox.value.trim().toLowerCase();
  for (const w of state.words) {
    w.el.classList.toggle("typed", t.length > 1 && w.text.toLowerCase().startsWith(t));
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    if (state.playing) { state.paused = !state.paused; status.textContent = state.paused ? "Paused." : "Resumed."; }
  }
  if (document.activeElement !== typebox && state.playing) typebox.focus();
});
document.getElementById("startBtn").addEventListener("click", startGame);
document.getElementById("againBtn").addEventListener("click", startGame);

// Screenshot modes: ?shot=start shows the title, ?shot=play freezes a
// lively mid-game scene, ?shot=end shows the game-over panel.
if (shotMode === "play" || shotMode === "end") {
  startGame();
  const demo = ["thunder", "galaxy", "lantern", "quicksilver", "harbor lights", "wizard"];
  for (let i = 0; i < demo.length; i++) {
    spawnWord();
    const w = state.words[state.words.length - 1];
    w.text = demo[i];
    w.el.textContent = (w.gold ? "★ " : "") + demo[i];
    w.y = 40 + i * 74;
    w.el.style.top = w.y + "px";
  }
  state.score = 1240; state.combo = 6; state.level = 3; state.zapped = 23;
  updateHud();
  state.paused = true;
  if (shotMode === "end") { state.lives = 0; updateHud(); gameOver(); }
} else {
  typebox.focus();
}
