// One-off import: turns a checkout of drkameleon/complete-hsk-vocabulary into
// the two small files in data/. Usage: node scripts/import-words.mjs <checkout>
import { readFileSync, writeFileSync } from 'node:fs';
const src = process.argv[2];
if (!src) throw new Error('Pass the path of a complete-hsk-vocabulary checkout');
const all = JSON.parse(readFileSync(`${src}/complete.json`, 'utf8'));

// Definitions that are true but useless as a prompt for a learner.
const poor = /^(surname |old variant|variant of|used in |see |abbr\. |\(archaic\)|\(old\)|\(bound form\)$|Japanese variant|erhua variant|Kangxi)/i;
// Where the source lists several readings, the first sensible one is not always
// the one HSK teaches. These fix the reading, form or meaning by hand.
const pinned = JSON.parse(readFileSync(new URL('./word-overrides.json', import.meta.url), 'utf8'));

function pick(entry) {
  const o = pinned[entry.simplified] ?? {};
  const scored = entry.forms.map((f, i) => {
    const good = f.meanings.filter((m) => !poor.test(m));
    const py = f.transcriptions.pinyin;
    let s = -i * 0.5;
    if (py[0] !== py[0].toLowerCase()) s -= 20;
    if (!good.length) s -= 30;
    s += Math.min(good.length, 6);
    return { f, good, s };
  });
  scored.sort((a, b) => b.s - a.s);
  const { f, good } = scored[0];
  const meanings = (good.length ? good : f.meanings)
    .map((m) => m.replace(/\s*\[[^\]]*\]/g, '').replace(/\s*\(Tw\)/g, '').trim())
    // The meaning is the question, so it must not contain the answer.
    .map((m) => m.replace(/\([^()]*[\u3400-\u9fff][^()]*\)/g, '').replace(/\s{2,}/g, ' ').trim())
    .filter((m) => m && !/[\u3400-\u9fff]/.test(m));
  const out = [];
  for (const m of meanings) {
    if (out.length === 3 || (out.length && out.join('; ').length + m.length > 70)) break;
    out.push(m);
  }
  return [entry.simplified, o.trad ?? f.traditional, o.pinyin ?? f.transcriptions.pinyin, o.meaning ?? out.join('; ')];
}

const hsk = {};
const lookup = [];
for (const e of all) {
  const w = pick(e);
  const lvl = e.level.find((l) => /^old-[1-4]$/.test(l));
  if (lvl) (hsk[lvl.slice(4)] ??= []).push([...w, e.frequency]);
  else if (w[3]) lookup.push(w);
}
for (const l of Object.keys(hsk)) hsk[l] = hsk[l].sort((a, b) => a[4] - b[4]).map((w) => w.slice(0, 4));
const lines = (a) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
writeFileSync('data/hsk.json', '{\n' + Object.entries(hsk).map(([k, v]) => `"${k}": ${lines(v)}`).join(',\n') + '\n}\n');
writeFileSync('data/lookup.json', lines(lookup) + '\n');
console.log(Object.entries(hsk).map(([k, v]) => `HSK ${k}: ${v.length}`).join(', '), `lookup: ${lookup.length}`);
