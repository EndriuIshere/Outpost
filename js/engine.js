/* The Outpost engine: iterative-deepening principal variation search with a
 * transposition table, null-move pruning, late-move reductions and quiescence.
 * Runs inside a worker, see pool.js.
 */
function ChessEngine(Core) {
  'use strict';
  const { Position, from, to, promo, uci, EP, CASTLE, KNIGHT_STEPS, KING_STEPS, DIAG, ORTHO } = Core;
  const INF = 32000, MATE = 30000, NEAR_MATE = 29000, MAX = 64;
  const VAL = [0, 100, 320, 330, 500, 950, 0, 0];

  const TT_BITS = 19, TT_MASK = (1 << TT_BITS) - 1;
  const ttKey = new Int32Array(1 << TT_BITS), ttMove = new Int32Array(1 << TT_BITS);
  const ttInfo = new Int32Array(1 << TT_BITS); // score+32768 << 16 | depth << 8 | flag
  const EXACT = 1, LOWER = 2, UPPER = 3;

  const moves = [], scores = [];
  for (let i = 0; i < MAX + 8; i++) { moves.push(new Int32Array(256)); scores.push(new Int32Array(256)); }
  const killers = new Int32Array((MAX + 8) * 2);
  const history = new Int32Array(16 * 128);
  const pv = new Int32Array((MAX + 8) * (MAX + 8)), pvLen = new Uint8Array(MAX + 8);
  const LMR = new Uint8Array(64 * 64);
  for (let d = 1; d < 64; d++) for (let n = 1; n < 64; n++) LMR[d * 64 + n] = Math.floor(0.6 + Math.log(d) * Math.log(n) / 2.1);

  const P = new Position();
  const clock = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  let nodes = 0, deadline = 0, stopped = false, rootSkip = [], rootPly = 0;

  /* ---------- evaluation ---------- */

  const files = [new Int8Array(10), new Int8Array(10)];
  const front = [new Int8Array(10), new Int8Array(10)];
  const PASSED_MG = [0, 0, 4, 10, 24, 48, 80, 0], PASSED_EG = [0, 6, 12, 28, 55, 95, 150, 0];
  const MOB_MG = [0, 0, 4, 4, 2, 1], MOB_EG = [0, 0, 3, 4, 4, 2], MOB_BASE = [0, 0, 4, 6, 7, 13];
  const ATTACK = [0, 0, 20, 20, 40, 80], ATTACK_SCALE = [0, 0, 50, 75, 88, 94, 97, 99, 100];

  function evaluate() {
    const b = P.board, L = P.list;
    let mg = P.mg, eg = P.eg;
    files[0].fill(0); files[1].fill(0); front[0].fill(7); front[1].fill(0);
    let pawns = 0;
    for (let c = 0; c < 2; c++) for (let i = 0, n = P.count[c]; i < n; i++) {
      const s = L[c * 16 + i];
      if ((b[s] & 7) !== 1) continue;
      const f = (s & 7) + 1, r = s >> 4; pawns++;
      files[c][f]++;
      if (c === 0) { if (r < front[0][f]) front[0][f] = r; } else if (r > front[1][f]) front[1][f] = r;
    }
    for (let c = 0; c < 2; c++) {
      const sign = c ? -1 : 1, them = c ^ 1, ek = P.king[them], own = files[c], opp = files[them];
      let m = 0, e = 0, bishops = 0, hits = 0, weight = 0;
      for (let i = 0, n = P.count[c]; i < n; i++) {
        const s = L[c * 16 + i], t = b[s] & 7, f = (s & 7) + 1, r = c ? 7 - (s >> 4) : s >> 4;
        if (t === 1) {
          if (own[f] > 1) { m -= 7; e -= 14; }
          if (!own[f - 1] && !own[f + 1]) { m -= 11; e -= 13; }
          const free = c === 0
            ? front[1][f] <= s >> 4 && front[1][f - 1] <= s >> 4 && front[1][f + 1] <= s >> 4
            : front[0][f] >= s >> 4 && front[0][f - 1] >= s >> 4 && front[0][f + 1] >= s >> 4;
          if (free) {
            m += PASSED_MG[r]; e += PASSED_EG[r];
            const stop = s + (c ? -16 : 16);
            if (b[stop]) e -= PASSED_EG[r] >> 2;
            if (r > 2) e += 4 * (dist(ek, stop) - dist(P.king[c], stop));
          }
        } else if (t === 6) {
          if (P.phase > 8 && r < 2) {
            const d = c ? -16 : 16; let shield = 0;
            for (let x = -1; x <= 1; x++) {
              const q = s + d + x;
              if (q & 0x88) continue;
              if (b[q] === (c << 3 | 1)) shield += 12;
              else if (!((q + d) & 0x88) && b[q + d] === (c << 3 | 1)) shield += 6;
              else if (!own[(q & 7) + 1]) shield -= 12;
            }
            m += shield;
          }
        } else {
          let mob = 0, near = 0;
          if (t === 2) {
            for (let j = 0; j < 8; j++) {
              const q = s + KNIGHT_STEPS[j];
              if (q & 0x88) continue;
              const v = b[q]; if (!v || v >> 3 !== c) mob++;
              if (dist(q, ek) < 2) near++;
            }
          } else for (let set = 0; set < 2; set++) {
            if (set ? t === 3 : t === 4) continue;
            const dirs = set ? ORTHO : DIAG;
            for (let j = 0; j < 4; j++) for (let q = s + dirs[j]; !(q & 0x88); q += dirs[j]) {
              if (dist(q, ek) < 2) near++;
              const v = b[q]; if (!v) { mob++; continue; }
              if (v >> 3 !== c) mob++;
              break;
            }
          }
          mob -= MOB_BASE[t]; m += mob * MOB_MG[t]; e += mob * MOB_EG[t];
          if (near) { hits++; weight += ATTACK[t] * near; }
          if (t === 3) bishops++;
          else if (t === 4) {
            if (!own[f]) { m += opp[f] ? 12 : 24; e += 10; }
          } else if (t === 2 && r >= 3 && r <= 5) {
            // Knight on a hole, backed by a pawn.
            const d = c ? 16 : -16, p = c << 3 | 1, x = s + d - 1, y = s + d + 1;
            if ((!(x & 0x88) && b[x] === p) || (!(y & 0x88) && b[y] === p)) { m += 14; e += 8; }
          }
        }
      }
      if (bishops > 1) { m += 24; e += 42; }
      m += weight * ATTACK_SCALE[hits > 8 ? 8 : hits] / 100 | 0;
      mg += sign * m; eg += sign * e;
    }
    // With no pawns left and a big edge, drive the losing king to the rim.
    if (!pawns && Math.abs(eg) > 250) {
      const w = eg > 0 ? 0 : 1, lk = P.king[w ^ 1], x = lk & 7, y = lk >> 4;
      const edge = Math.max(3 - x, x - 4) + Math.max(3 - y, y - 4);
      eg += (w ? -1 : 1) * (edge * 14 + (14 - manhattan(lk, P.king[w])) * 5);
    }
    const ph = P.phase > 24 ? 24 : P.phase;
    let s = (mg * ph + eg * (24 - ph)) / 24 | 0;
    if (!pawns && Math.abs(s) < 420) s = s / 4 | 0;
    return (P.turn ? -s : s) + 10;
  }
  const dist = (a, b) => { const x = Math.abs((a & 7) - (b & 7)), y = Math.abs((a >> 4) - (b >> 4)); return x > y ? x : y; };
  const manhattan = (a, b) => Math.abs((a & 7) - (b & 7)) + Math.abs((a >> 4) - (b >> 4));

  /* ---------- search ---------- */

  function rank(ply, n, hashMove) {
    const M = moves[ply], S = scores[ply], b = P.board, k1 = killers[ply * 2], k2 = killers[ply * 2 + 1];
    for (let i = 0; i < n; i++) {
      const m = M[i], v = b[to(m)] & 7;
      S[i] = m === hashMove ? 1 << 30
        : v || m & EP ? (1 << 24) + VAL[v || 1] * 16 - VAL[b[from(m)] & 7]
        : promo(m) === 5 ? (1 << 24) + 9000
        : m === k1 ? 1 << 23 : m === k2 ? (1 << 23) - 1
        : history[b[from(m)] * 128 + to(m)];
    }
  }
  function pick(ply, i, n) {
    const M = moves[ply], S = scores[ply];
    let best = i;
    for (let j = i + 1; j < n; j++) if (S[j] > S[best]) best = j;
    const m = M[best];
    if (best !== i) { M[best] = M[i]; M[i] = m; const s = S[best]; S[best] = S[i]; S[i] = s; }
    return m;
  }

  function quiesce(alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && clock() > deadline) stopped = true;
    if (stopped) return 0;
    if (ply >= MAX) return evaluate();
    const check = P.inCheck();
    let best = -INF;
    if (!check) {
      best = evaluate();
      if (best >= beta) return best;
      if (best > alpha) alpha = best;
    }
    const stand = best, n = P.gen(moves[ply], !check);
    rank(ply, n, 0);
    let any = false;
    for (let i = 0; i < n; i++) {
      const m = pick(ply, i, n);
      if (!check) {
        const v = VAL[P.board[to(m)] & 7] || (m & EP ? 100 : 0);
        if (!promo(m) && stand + v + 180 < alpha) continue;
        if (v < VAL[P.board[from(m)] & 7] && P.see(m) < 0) continue;
      }
      if (!P.make(m)) continue;
      any = true;
      const s = -quiesce(-beta, -alpha, ply + 1);
      P.undo();
      if (stopped) return 0;
      if (s > best) { best = s; if (s > alpha) alpha = s; if (s >= beta) break; }
    }
    return check && !any ? -MATE + ply : best;
  }

  function search(depth, alpha, beta, ply, canNull) {
    pvLen[ply] = 0;
    const check = P.inCheck();
    if (check) depth++;
    if (depth <= 0) return quiesce(alpha, beta, ply);
    if ((++nodes & 1023) === 0 && clock() > deadline) stopped = true;
    if (stopped) return 0;
    if (ply) {
      if (P.half >= 100 || P.bareDraw() || P.repeats()) return 0;
      alpha = Math.max(alpha, -MATE + ply); beta = Math.min(beta, MATE - ply - 1);
      if (alpha >= beta) return alpha;
    }
    if (ply >= MAX) return evaluate();
    const pvNode = beta - alpha > 1, slot = P.lo & TT_MASK;
    let hashMove = 0;
    if (ttKey[slot] === P.hi && ttInfo[slot]) {
      hashMove = ttMove[slot];
      const info = ttInfo[slot], d = info >> 8 & 255, flag = info & 255;
      let s = (info >>> 16) - 32768;
      if (s > NEAR_MATE) s -= ply; else if (s < -NEAR_MATE) s += ply;
      if (!pvNode && ply && d >= depth && (flag === EXACT || (flag === LOWER ? s >= beta : s <= alpha))) return s;
    }
    let still = 0;
    if (!pvNode && !check && Math.abs(beta) < NEAR_MATE) {
      still = evaluate();
      if (depth <= 6 && still - 80 * depth >= beta) return still;
      if (canNull && depth >= 3 && still >= beta && hasPieces()) {
        P.makeNull();
        const s = -search(depth - 3 - (depth / 5 | 0), -beta, -beta + 1, ply + 1, false);
        P.undoNull();
        if (stopped) return 0;
        if (s >= beta) return s > NEAR_MATE ? beta : s;
      }
    }
    if (!hashMove && depth >= 6 && pvNode) { search(depth - 3, alpha, beta, ply, false); if (stopped) return 0; if (ttKey[slot] === P.hi) hashMove = ttMove[slot]; }

    const n = P.gen(moves[ply], false), start = alpha;
    rank(ply, n, hashMove);
    let best = -INF, bestMove = 0, played = 0;
    for (let i = 0; i < n; i++) {
      const m = pick(ply, i, n);
      if (!ply && rootSkip.includes(m)) continue;
      const quiet = !P.board[to(m)] && !promo(m) && !(m & EP), piece = P.board[from(m)];
      if (!pvNode && !check && quiet && played && depth <= 3 && still + 90 + 110 * depth < alpha && best > -NEAR_MATE) continue;
      if (!P.make(m)) continue;
      played++;
      let s;
      if (played === 1) s = -search(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        let r = 0;
        if (depth >= 3 && played > 3 && quiet && !check) {
          r = LMR[Math.min(depth, 63) * 64 + Math.min(played, 63)];
          if (pvNode && r) r--;
          if (m === killers[ply * 2] && r) r--;
          if (r > depth - 2) r = depth - 2;
        }
        s = -search(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && r) s = -search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && s < beta) s = -search(depth - 1, -beta, -alpha, ply + 1, true);
      }
      P.undo();
      if (stopped) return 0;
      if (s > best) {
        best = s; bestMove = m;
        if (s > alpha) {
          alpha = s;
          const row = ply * (MAX + 8), next = row + MAX + 8, len = pvLen[ply + 1];
          pv[row] = m;
          for (let j = 0; j < len; j++) pv[row + 1 + j] = pv[next + j];
          pvLen[ply] = len + 1;
          if (s >= beta) {
            if (quiet) {
              if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
              const h = piece * 128 + to(m);
              history[h] += depth * depth;
              if (history[h] > 1 << 20) for (let j = 0; j < history.length; j++) history[j] >>= 1;
            }
            break;
          }
        }
      }
    }
    if (!played) return ply || !rootSkip.length ? (check ? -MATE + ply : 0) : -INF;
    if (ply || !rootSkip.length) {
      let s = best;
      if (s > NEAR_MATE) s += ply; else if (s < -NEAR_MATE) s -= ply;
      ttKey[slot] = P.hi; ttMove[slot] = bestMove;
      ttInfo[slot] = (s + 32768) << 16 | Math.min(depth, 255) << 8 | (best >= beta ? LOWER : best > start ? EXACT : UPPER);
    }
    return best;
  }
  function hasPieces() {
    const c = P.turn, base = c * 16;
    for (let i = 0; i < P.count[c]; i++) { const t = P.board[P.list[base + i]] & 7; if (t > 1 && t < 6) return true; }
    return false;
  }

  function setup(fen, line) {
    P.load(fen);
    for (const u of line || []) { const m = P.parse(u); if (!m || !P.make(m)) break; }
    rootPly = P.ply;
  }

  const describe = (score, depth) => {
    const line = Array.from(pv.subarray(0, pvLen[0]), uci);
    const o = { cp: score, mate: 0, depth, pv: line };
    if (Math.abs(score) > NEAR_MATE) {
      o.mate = Math.sign(score) * Math.ceil((MATE - Math.abs(score)) / 2);
      o.cp = Math.sign(score) * (10000 - Math.abs(o.mate) * 10);
    }
    return o;
  };

  /* Scores are from the side to move. opts: { depth, time, lines }.
   * report(result) fires after each completed depth. */
  function analyse(fen, line, opts, report) {
    setup(fen, line);
    nodes = 0; stopped = false;
    const t0 = clock(); deadline = t0 + (opts.time || 1000);
    killers.fill(0); for (let i = 0; i < history.length; i++) history[i] >>= 3;
    const legal = P.legal(), want = Math.min(opts.lines || 1, legal.length), top = Math.min(opts.depth || 40, 50);
    let result = { lines: [], depth: 0, nodes: 0, time: 0, legal: legal.length };
    if (!legal.length) { result.over = P.inCheck() ? 'mate' : 'stalemate'; return result; }
    const guess = [];
    for (let d = 1; d <= top; d++) {
      const found = [];
      rootSkip = [];
      for (let k = 0; k < want; k++) {
        let lo = -INF, hi = INF, w = 35, s = 0;
        if (d > 4 && guess[k] !== undefined && Math.abs(guess[k]) < NEAR_MATE) { lo = guess[k] - w; hi = guess[k] + w; }
        for (;;) {
          s = search(d, lo, hi, 0, false);
          if (stopped) break;
          if (s <= lo) lo = Math.max(-INF, lo - (w *= 3)); else if (s >= hi) hi = Math.min(INF, hi + (w *= 3)); else break;
          if (w > 900) { lo = -INF; hi = INF; }
        }
        if (stopped || !pvLen[0]) break;
        guess[k] = s; found.push(describe(s, d)); rootSkip.push(pv[0]);
      }
      if (stopped && found.length < want) {
        // Keep a deeper first line if it finished; pad with the previous depth.
        if (found.length && result.lines.length) {
          const seen = new Set(found.map(l => l.pv[0]));
          result.lines = found.concat(result.lines.filter(l => !seen.has(l.pv[0]))).slice(0, want);
        }
        break;
      }
      found.sort((a, b) => b.cp - a.cp);
      result = { lines: found, depth: d, nodes, time: clock() - t0, legal: legal.length };
      if (report) report(result);
      if (legal.length === 1 && d >= 8) break;
      if (want === 1 && found[0].mate && d > Math.abs(found[0].mate) * 2 + 2) break;
      if (clock() - t0 > (opts.time || 1000) * 0.62 && !opts.full) break;
    }
    rootSkip = [];
    // Out of time before depth 1 finished: still answer with a legal move.
    if (!result.lines.length) result.lines = [{ cp: 0, mate: 0, depth: 0, pv: [uci(legal[0])] }];
    result.nodes = nodes; result.time = clock() - t0;
    return result;
  }

  /* ---------- playing below full strength ---------- */

  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

  // bot: { depth, noise, slip, time, style }. Returns a coordinate move.
  function play(fen, line, bot) {
    if (!bot.noise && !bot.slip) {
      const r = analyse(fen, line, { depth: bot.depth || 40, time: bot.time || 1200, lines: 1 });
      return r.lines[0].pv[0];
    }
    setup(fen, line);
    const width = bot.depth <= 4 ? 64 : 6;
    const r = analyse(fen, line, { depth: bot.depth, time: bot.time || 900, lines: width });
    const seen = r.lines;
    if (Math.random() < bot.slip) return seen[Math.random() * Math.ceil(seen.length * 0.6) | 0].pv[0];
    let best = null, top = -Infinity;
    for (const l of seen) {
      const m = P.parse(l.pv[0]), s = l.cp + gauss() * bot.noise + taste(m, bot.style || {});
      if (s > top) { top = s; best = l; }
    }
    return best.pv[0];
  }
  // Small nudges that give each opponent a recognisable way of playing.
  function taste(m, st) {
    const t = P.board[from(m)] & 7, cap = P.board[to(m)] & 7, us = P.turn;
    const fwd = (us ? -1 : 1) * ((to(m) >> 4) - (from(m) >> 4));
    let s = 0;
    if (cap && st.capture) s += st.capture;
    if (t === 5 && st.queen) s += st.queen;
    if (t === 1 && st.pawn) s += st.pawn * (fwd > 1 ? 1 : 0.6);
    if (m & CASTLE && st.castle) s += st.castle;
    if (st.attack) { s += st.attack * (dist(from(m), P.king[us ^ 1]) - dist(to(m), P.king[us ^ 1])) / 2; if (P.make(m)) { if (P.inCheck()) s += st.attack; P.undo(); } }
    if (st.trade && cap && cap === t) s += st.trade;
    return s;
  }

  return { analyse, play, evaluate: fen => { P.load(fen); return evaluate(); } };
}
