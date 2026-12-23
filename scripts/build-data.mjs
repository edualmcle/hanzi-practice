// Builds public/data/ from hanzi-writer-data and the word lists.
//   starter.json    strokes for every starter-list character and look-alike
//   more/NN.json    strokes for all other characters, fetched when she adds a word
//   supported.json  every character that has stroke data
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, copyFileSync } from 'node:fs';
import { CHUNKS } from './chunks.mjs';
const out = 'public/data';
if (existsSync(`${out}/supported.json`) && !process.argv.includes('--force')) process.exit(0);
mkdirSync(`${out}/more`, { recursive: true });
const src = 'node_modules/hanzi-writer-data';
const hsk = JSON.parse(readFileSync('data/hsk.json', 'utf8'));
const looks = JSON.parse(readFileSync('data/lookalikes.json', 'utf8'));
const starter = new Set(looks.flatMap((g) => [...g]));
for (const list of Object.values(hsk)) for (const [s, t] of list) for (const c of s + t) starter.add(c);

const chars = readdirSync(src).filter((f) => /^.\.json$/u.test(f)).map((f) => [...f][0]);
const first = {};
const chunks = Array.from({ length: CHUNKS }, () => ({}));
for (const c of chars) {
  const d = JSON.parse(readFileSync(`${src}/${c}.json`, 'utf8'));
  const v = { s: d.strokes.map((p) => p.replace(/ ?([MQLCZ]) ?/g, '$1')), m: d.medians };
  if (d.radStrokes?.length) v.r = d.radStrokes;
  if (starter.has(c)) first[c] = v;
  else chunks[c.codePointAt(0) % CHUNKS][c] = v;
}
// The Arphic Public License asks for a notice inside every modified file.
const notice = 'Stroke data (C) 1999 Arphic Technology Co., Ltd., Arphic Public License, see ARPHICPL.TXT. From Make Me a Hanzi via hanzi-writer-data 2.0.1. Changed December 2026: characters combined into one JSON file and spaces removed from outlines.';
const pack = (chars) => JSON.stringify({ _: notice, ...chars });
const missing = [...starter].filter((c) => !first[c]);
writeFileSync(`${out}/starter.json`, pack(first));
chunks.forEach((c, i) => writeFileSync(`${out}/more/${i}.json`, pack(c)));
writeFileSync(`${out}/supported.json`, JSON.stringify(chars.join('')));
copyFileSync('data/hsk.json', `${out}/hsk.json`);
copyFileSync('data/lookup.json', `${out}/lookup.json`);
copyFileSync(`${src}/ARPHICPL.TXT`, `${out}/ARPHICPL.TXT`);
console.log(`${chars.length} characters, ${Object.keys(first).length} in the starter pack. No data for: ${missing.join('') || 'none'}`);
