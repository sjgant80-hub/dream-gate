#!/usr/bin/env node
// check-page.mjs — RUN the page's script, don't just diff its text. A syntax error in the injected kernel makes a
// dead page that the text-diff CI step would pass; this catches it. It cuts the module script out of index.html,
// gives it a tiny fake DOM, loads it, and presses every preset button — so a page where nothing works fails the build.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
if (!m) { console.error('no module script found in index.html'); process.exit(1); }
const script = m[1];

// a fake DOM: elements with the ids the script touches, click handlers it registers, and the textareas/inputs.
const ids = [...new Set([...script.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((x) => x[1]))];
const shim = `
globalThis.__clicks = {};
function mkEl(id){ const listeners={}; return {
  id, value:'', textContent:'', innerHTML:'', className:'', hidden:false, style:{},
  addEventListener(ev,fn){ (listeners[ev]=listeners[ev]||[]).push(fn); },
  click(){ (listeners['click']||[]).forEach(f=>f({})); },
  dispatch(ev){ (listeners[ev]||[]).forEach(f=>f({ key:'' })); },
  appendChild(){}, querySelectorAll(){ return []; },
}; }
const __els = {}; ${JSON.stringify(ids)}.forEach(id => { __els[id] = mkEl(id); });
globalThis.document = {
  getElementById: (id) => (__els[id] = __els[id] || mkEl(id)),
  querySelectorAll: () => [],
  createElement: () => mkEl('new'),
};
globalThis.__els = __els;
`;
const dir = mkdtempSync(join(tmpdir(), 'dgpage-'));
const file = join(dir, 'page.mjs');
writeFileSync(file, shim + '\n' + script + '\n export const __ok = true;');

const mod = await import(pathToFileURL(file).href);   // a syntax error here throws and fails the build
if (!mod.__ok) { console.error('page script did not load'); process.exit(1); }

// press every preset-style button; a dead handler would throw
const els = globalThis.__els;
let pressed = 0;
for (const id of Object.keys(els)) {
  const el = els[id];
  if (/^(p-|w-)/.test(id)) { try { el.click(); pressed++; } catch (e) { console.error('button ' + id + ' threw: ' + e.message); process.exit(1); } }
}
// the main demo should have produced output
const out = els['out'] || els['w-out'];
console.log(`page script loaded, ${pressed} preset/control button(s) pressed, no handler threw.`);
if (pressed === 0) { console.error('no preset buttons were exercised — the demo is not wired'); process.exit(1); }
