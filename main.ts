// WordStorm — make.fun entry program (Node 22, standard library only).
//
// The game itself is the static site in game/ (index.html + ES modules,
// no build step, no network). This program hands it in: it copies game/
// and screenshots/ into the output directory and writes dossier.json,
// the summary the judge reads, using the vendored make.fun library.
//
// Run it the way the grader does, or locally with an output override:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
// A fresh hand-in every run: stale files from a previous run must not linger.
cpSync(join(here, "game"), join(out, "game"), { recursive: true, force: true });
if (existsSync(join(here, "screenshots"))) {
  mkdirSync(join(out, "screenshots"), { recursive: true });
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// The caps the scorer itself enforces; staying inside them here means
// the hand-in cannot be refused for size or count reasons downstream.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
  console.log("WordStorm handed in: game, screenshots and dossier.json are in " + out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error("WordStorm hand-in refused: " + err.message);
    process.exit(1);
  }
  throw err;
}
