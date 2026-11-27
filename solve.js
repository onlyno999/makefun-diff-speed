// solve.js — a fast drop-in for makefun-diff 1.0.0 (diff-speed-01-run-20261126).
//
// run(input) returns exactly makefun-diff 1.0.0's patch of { old, new }:
// the common prefix is kept, then the common suffix of what is left, and
// between them Myers's greedy search, furthest-reaching on each diagonal,
// deletion winning a tie, following every run of equal lines as far as it
// goes, the first path to both ends being the script; the patch is then
// formatted with 3 kept lines of context and runs at most 6 kept lines
// apart sharing a hunk.
//
// Speed comes from three places: lines are interned to integer ids once,
// so every comparison in the search is an int compare; the search state is
// Int32Array V arrays with no object allocated per step; and the trace kept
// for backtracking is flat integer windows, not linked path objects.

const KEEP = 0;
const DELETE = 1;
const INSERT = 2;

/** A text's lines, each with its "\n" (the last one without, when the text does not end in one). */
function tokenize(text) {
  const parts = text.split('\n');
  const lines = new Array(parts.length);
  let n = 0;
  for (let i = 0; i < parts.length - 1; i++) lines[n++] = parts[i] + '\n';
  if (parts[parts.length - 1] !== '') lines[n++] = parts[parts.length - 1];
  lines.length = n;
  return lines;
}

/** The runs of the edit script of oldIds into newIds: [{ kind, count }], in order.
 *  Each array carries one fresh sentinel id past its end, the two sentinels
 *  different from each other and from every line id, so a snake stops at the
 *  boundary on the compare alone and needs no bounds check. */
function editRuns(a, b) {
  const N = a.length - 1;
  const M = b.length - 1;
  if (N === 0 && M === 0) return [];
  const maxD = N + M;
  const off = maxD + 1;
  // V[k] holds the old lines consumed on diagonal k, -1 for unreached.
  const V = new Int32Array(2 * maxD + 3).fill(-1);
  const trace = [];
  // d = 0: the opening snake from (0, 0).
  let x = 0;
  let y = 0;
  while (a[x] === b[y]) {
    x++;
    y++;
  }
  V[off] = x;
  trace.push(V.slice(off, off + 1));
  if (x >= N && y >= M) return [{ kind: KEEP, count: N }];
  let foundD = -1;
  let foundK = 0;
  for (let d = 1; d <= maxD; d++) {
    let done = false;
    for (let k = -d; k <= d; k += 2) {
      const i = off + k;
      const prevDel = V[i - 1];
      const prevIns = V[i + 1];
      let nx;
      // Deletion when it can move and (no insertion can, or it reaches at
      // least as far into the old text); insertion otherwise.
      if (prevDel >= 0 && prevDel < N && (prevIns < 0 || prevIns - (k + 1) >= M || prevDel + 1 >= prevIns)) nx = prevDel + 1;
      else if (prevIns >= 0 && prevIns - (k + 1) < M) nx = prevIns;
      else {
        V[i] = -1;
        continue;
      }
      let ny = nx - k;
      while (a[nx] === b[ny]) {
        nx++;
        ny++;
      }
      V[i] = nx;
      if (nx >= N && ny >= M) {
        foundD = d;
        foundK = k;
        done = true;
        break;
      }
    }
    trace.push(V.slice(off - d, off + d + 1));
    if (done) break;
  }
  if (foundD < 0) throw new Error('diff-speed: the search ended without reaching both ends');
  // Backtrack from (foundD, foundK): undo each edit, then its snake.
  const rev = [];
  x = V[off + foundK];
  y = x - foundK;
  let k = foundK;
  for (let d = foundD; d >= 1; d--) {
    const prev = trace[d - 1];
    const base = d - 1;
    const prevDel = prev[k - 1 + base];
    const prevIns = prev[k + 1 + base];
    const canDel = prevDel >= 0 && prevDel < N;
    const canIns = prevIns >= 0 && prevIns - (k + 1) < M;
    const isDel = canDel && (!canIns || prevDel + 1 >= prevIns);
    const xe = isDel ? prevDel + 1 : prevIns;
    while (x > xe) {
      rev.push(KEEP);
      x--;
      y--;
    }
    if (isDel) {
      rev.push(DELETE);
      x--;
      k--;
    } else {
      rev.push(INSERT);
      y--;
      k++;
    }
  }
  while (x > 0) {
    rev.push(KEEP);
    x--;
    y--;
  }
  // Group the reversed single steps into runs, in order.
  const runs = [];
  for (let i = rev.length - 1; i >= 0; i--) {
    const kind = rev[i];
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === kind) last.count++;
    else runs.push({ kind, count: 1 });
  }
  return runs;
}

/** A line as the patch writes it: its op, the line, a newline, and "%" on a line of its own when it had none. */
function written(op, line) {
  return line.endsWith('\n') ? `${op}${line}` : `${op}${line}\n%\n`;
}

/** makefun-diff 1.0.0's patch of input.old into input.new. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('diff-speed: the input is { old, new }, two strings');
  }
  const aLines = tokenize(input.old);
  const bLines = tokenize(input.new);
  const n = aLines.length;
  const m = bLines.length;
  // Intern every line once: the search then compares integer ids.
  const ids = new Map();
  const a = new Int32Array(n);
  const b = new Int32Array(m);
  for (let i = 0; i < n; i++) {
    const line = aLines[i];
    let id = ids.get(line);
    if (id === undefined) {
      id = ids.size;
      ids.set(line, id);
    }
    a[i] = id;
  }
  for (let i = 0; i < m; i++) {
    const line = bLines[i];
    let id = ids.get(line);
    if (id === undefined) {
      id = ids.size;
      ids.set(line, id);
    }
    b[i] = id;
  }
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  // The middle, each side with one fresh sentinel past its end so the
  // snakes in editRuns stop on the compare alone.
  const midN = n - prefix - suffix;
  const midM = m - prefix - suffix;
  const midA = new Int32Array(midN + 1);
  const midB = new Int32Array(midM + 1);
  midA.set(a.subarray(prefix, n - suffix));
  midB.set(b.subarray(prefix, m - suffix));
  midA[midN] = ids.size;
  midB[midM] = ids.size + 1;
  runs.push(...editRuns(midA, midB));
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two kept lines.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 6 kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 6) h.push(c);
    else hunks.push([c]);
  }
  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - 3);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(3, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written('=', aLines[at]));
      for (let i = 0; i < c.dels; i++) out.push(written('-', aLines[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written('+', bLines[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written('=', aLines[at]));
  }
  return out.join('');
}
