#!/usr/bin/env node
// check-page.mjs — RUN the page's script, don't just diff its text. A syntax error, a misnamed function, or a
// button wired to an id that is not in the HTML all make a dead page that the text-diff CI step would pass.
// This cuts the module script out of index.html, builds a fake document from the ids THAT ARE REALLY IN THE HTML
// (and throws on any other), loads the script, presses every preset, and asserts what one preset shows.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (!m) { console.error('no module script found in index.html'); process.exit(1); }
const script = m[1];

// the ids that genuinely exist in the HTML — a button wired to anything else must fail.
const realIds = [...new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((x) => x[1]))];

const shim = `
const __real = new Set(${JSON.stringify(realIds)});
function mkEl(id){ const L={}; const el = {
  id, value:'', textContent:'', innerHTML:'', className:'', hidden:false, style:{}, children:[],
  addEventListener(ev,fn){ (L[ev]=L[ev]||[]).push(fn); },
  click(){ (L['click']||[]).forEach(f=>f({})); },
  dispatch(ev){ (L[ev]||[]).forEach(f=>f({ key:'' })); },
  appendChild(c){ this.children.push(c); }, querySelectorAll(){ return []; },
}; return el; }
const __els = {};
globalThis.document = {
  getElementById(id){
    if (!__real.has(id)) throw new Error('getElementById("'+id+'") — no such id in the HTML (dead wiring)');
    return (__els[id] = __els[id] || mkEl(id));
  },
  querySelectorAll(sel){
    // the page uses querySelectorAll('#examples button') / '#w-dreamed' etc.; return empty lists (no children in the fake)
    return [];
  },
  createElement(){ return mkEl('created'); },
};
globalThis.__els = __els;
`;
const dir = mkdtempSync(join(tmpdir(), 'dgpage-'));
const file = join(dir, 'page.mjs');
writeFileSync(file, shim + '\n' + script + '\n export const __ok = true;');

const mod = await import(pathToFileURL(file).href);   // a syntax error, bad id, or missing function throws here
if (!mod.__ok) { console.error('page script did not load'); process.exit(1); }

const els = globalThis.__els;
const g = (id) => els[id];

// press every preset-style button; a dead handler would throw
let pressed = 0;
for (const id of Object.keys(els)) if (/^(p-|w-)/.test(id) && typeof els[id].click === 'function') { els[id].click(); pressed++; }
if (pressed === 0) { console.error('no preset buttons were exercised — the demo is not wired'); process.exit(1); }

// assert a preset actually produced the expected output (not just "did not throw").
// the wake-review "mixed" night holds 4 of 5 memories; press it and check the verdict text.
if (g('w-mixed')) {
  g('w-mixed').click();
  const v = g('w-verdict') ? g('w-verdict').textContent : '';
  if (!/\b4 held\b/.test(v)) { console.error('the mixed wake-review preset did not show "4 held" — got: ' + JSON.stringify(v)); process.exit(1); }
}
// the dream-gate "good" night ADOPTS; press it and check.
if (g('p-good')) {
  g('p-good').click();
  const v = g('verdict') ? g('verdict').textContent : '';
  if (!/ADOPT/.test(v)) { console.error('the "good night" preset did not ADOPT — got: ' + JSON.stringify(v)); process.exit(1); }
}
console.log(`page script loaded, ${pressed} preset/control button(s) pressed, output asserted — no dead wiring.`);
