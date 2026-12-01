#!/usr/bin/env node
// make-page.mjs — the one-kernel rule: index.html carries the REAL kernel.mjs between
// markers, injected by this script and never hand-edited. CI re-runs this and diffs;
// a page whose decision logic drifted from the gated kernel fails the build.
import { readFileSync, writeFileSync } from 'node:fs';

const kernel = readFileSync(new URL('./kernel.mjs', import.meta.url), 'utf8')
  .replace(/^import .*$/gm, '')                       // the page provides createHash etc. itself
  .replace(/^export default[\s\S]*?;\s*$/m, '')       // a default export would become a bare `default {…}` — a syntax error
  .replace(/^export\s*\{[^}]*\}\s*(from[^;]*)?;?\s*$/gm, '')  // a re-export `export { x as y };` would become `{ x as y };` — also a syntax error
  .replace(/^export /gm, '')                          // a plain `export function`/`export const` → drop the keyword, keep the declaration
  .replace(/\r\n/g, '\n')
  .trimEnd();

// The injected script must parse on its own — a syntax error here means a dead page the text-diff CI step would miss.
// This guard is the EARLY stop; tools/check-page.mjs is the REAL stop (it loads and runs the page). If the kernel ever
// grows a module form this misses, check-page fails the build, so nothing dead can ship.
if (/^\s*(export|import|default )/m.test(kernel) || /^\s*\{[^}]*\bas\b[^}]*\}\s*;?\s*$/m.test(kernel)) {
  console.error('kernel still has module syntax after stripping — the page would not parse'); process.exit(1);
}

const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const BEGIN = '// ⟦KERNEL-BEGIN⟧ generated from kernel.mjs by make-page.mjs — do not edit here';
const END = '// ⟦KERNEL-END⟧';
const a = page.indexOf(BEGIN), b = page.indexOf(END);
if (a === -1 || b === -1 || b < a) { console.error('markers missing or reversed in index.html'); process.exit(1); }
const next = page.slice(0, a + BEGIN.length) + '\n' + kernel + '\n' + page.slice(b);
writeFileSync(new URL('./index.html', import.meta.url), next);
console.log('kernel injected: ' + kernel.length + ' chars between the markers');
