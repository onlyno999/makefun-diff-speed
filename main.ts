// main.ts — the driver for solve.js (diff-speed-01-run-20261126, program/v1, node22).
//
// It reads /input/cases.json, answers each case on its own with run, and
// writes /output/answers.json, one patch string per case, in case order.
// Incremental marking is off before solve.js is imported, the same as the
// baseline's driver does it, because the timed heat scores on CPU time.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';

setFlagsFromString('--no-incremental-marking');

const { run } = await import(new URL('./solve.js', import.meta.url).href);
if (typeof run !== 'function') throw new Error('solve.js exports no function run');

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const cases = JSON.parse(readFileSync(join(INPUT_DIR, 'cases.json'), 'utf8'));
if (!Array.isArray(cases)) throw new Error('cases.json is not an array');
const answers = [];
for (const c of cases) answers.push(run(c.input));

mkdirSync(OUTPUT_DIR, { recursive: true });
writeFileSync(join(OUTPUT_DIR, 'answers.json'), `${JSON.stringify(answers)}\n`);
