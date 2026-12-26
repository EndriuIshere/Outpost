/* Game review: classify every move, score accuracy, and explain what happened.
 * All evaluations are stored from White's point of view. */
'use strict';
const CLASSES = {
  brilliant: { label: 'Brilliant', mark: '!!', note: 'A sound sacrifice that is also the right move' },
  great: { label: 'Great find', mark: '!', note: 'The only move that keeps your result' },
  best: { label: 'Best', mark: 'star', note: 'The engine’s first choice' },
  strong: { label: 'Strong', mark: 'check', note: 'Almost as good as the best move' },
  good: { label: 'Good', mark: 'dot', note: 'Solid, gives away very little' },
  book: { label: 'Book', mark: 'book', note: 'Known opening theory' },
  forced: { label: 'Forced', mark: 'to', note: 'The only legal move' },
  inaccuracy: { label: 'Inaccuracy', mark: '?!', note: 'Costs 5 to 10 points of winning chances' },
  mistake: { label: 'Mistake', mark: '?', note: 'Costs 10 to 20 points of winning chances' },
  miss: { label: 'Missed chance', mark: 'x', note: 'Let an opponent’s error go unpunished' },
  blunder: { label: 'Blunder', mark: '??', note: 'Costs 20 points or more of winning chances' },
};
function classIcon(k) {
  const m = CLASSES[k].mark, p = {
    star: '<path d="M12 5l2.200 4.500 4.900.7-3.600 3.400.9 4.900L12 16.200 7.600 18.500l.9-4.900L4.900 10.200l4.900-.7z" fill="#fff"/>',
    check: '<path d="M6.500 12.500l3.600 3.600 7.400-7.800" fill="none" stroke="#fff" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>',
    dot: '<circle cx="12" cy="12" r="4" fill="#fff"/>', to: '<path d="M6 12h11M13 7.500l4.500 4.500-4.500 4.500" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
    book: '<path d="M12 8c-1.800-1.300-4-1.300-6-1v9.500c2-.3 4.200-.3 6 1 1.800-1.300 4-1.300 6-1V7c-2-.3-4.200-.3-6 1z" fill="#fff"/>',
    x: '<path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  }[m] || `<text x="12" y="17" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">${m}</text>`;
  return `<svg class="ci" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.500" class="k-${k}"/>${p}</svg>`;
}

const Review = {
  budgets: { quick: [180, 14], standard: [450, 18], deep: [1800, 24] },   // ms and depth per position

  // Evaluate all positions of a game. Returns { done, cancel }.
  // The first pass finds the mistakes, the second looks at those positions again for
  // longer: the advice given there has to rest on a line that holds up.
  start(nodes, level, onProgress) {
    const [base, depth] = this.budgets[level] || this.budgets.standard, close = level !== 'quick';
    const jobs = nodes.map(n => {
      const p = new C.Position(n.fen), over = p.outcome();
      if (over && /checkmate|stalemate|insufficient/.test(over.reason)) return { skip: { over: over.result, lines: [] } };
      return { fen: n.fen, opts: { time: Book.knows(n.fen) ? base * 0.5 : base, lines: 2, depth } };
    });
    let n = 0, b = Engine.batch(jobs, () => onProgress && onProgress(++n / jobs.length, false));
    const done = b.done.then(raw => {
      const first = this.judge(nodes, raw); if (!close) return first;
      const again = new Set(), worst = first.loss.map((l, i) => [l, i]).filter(([l, i]) => i && (l >= 4 || /brilliant|great|miss/.test(first.cls[i])) && first.cls[i] !== 'book').sort((x, y) => y[0] - x[0]).slice(0, 10);
      for (const [, i] of worst) { again.add(i - 1); again.add(i); }
      const which = [...again].filter(i => !jobs[i].skip); if (!which.length) return first;
      n = 0; b = Engine.batch(which.map(i => ({ fen: jobs[i].fen, opts: { time: level === 'deep' ? 3000 : 1500, lines: 2, depth: depth + 5 } })), () => onProgress && onProgress(++n / which.length, true));
      return b.done.then(more => { which.forEach((i, k) => { if (more[k].lines.length && more[k].depth >= raw[i].depth) raw[i] = more[k]; }); return this.judge(nodes, raw); });
    });
    return { cancel: () => b.cancel(), done };
  },

  normalise(node, r) {
    const turn = node.fen.split(' ')[1] === 'b' ? 1 : 0;
    if (r.over && !r.lines.length) {
      const res = r.over === 'mate' ? (turn ? '1-0' : '0-1') : r.over === 'stalemate' ? '1/2-1/2' : r.over;
      return { over: res, cp: res === '1-0' ? 10000 : res === '0-1' ? -10000 : 0, mate: 0, pv: [] };
    }
    const a = whiteView(r.lines[0], turn), b = r.lines[1] && whiteView(r.lines[1], turn);
    return { cp: a.cp, mate: a.mate, pv: a.pv.slice(0, 8), depth: a.depth, alt: b ? { cp: b.cp, mate: b.mate, pv: b.pv.slice(0, 6) } : null, only: r.legal === 1 };
  },

  // evals[i] describes the position after i half-moves.
  judge(nodes, raw) {
    const evals = raw.map((r, i) => this.normalise(nodes[i], r)), cls = [null], loss = [0], acc = [null];
    for (let i = 1; i < nodes.length; i++) {
      const j = this.move(nodes[i - 1], nodes[i], evals[i - 1], evals[i], i > 1 ? loss[i - 1] : 0);
      cls.push(j.cls); loss.push(j.loss); acc.push(j.acc);
    }
    return { v: 1, evals, cls, loss: loss.map(x => +x.toFixed(1)), acc: { w: this.total(evals, acc, 0, nodes), b: this.total(evals, acc, 1, nodes) }, moveAcc: acc.map(a => a == null ? null : Math.round(a)) };
  },

  move(before, after, eb, ea, prevLoss) {
    const turn = before.fen.split(' ')[1] === 'b' ? 1 : 0, mine = cp => turn ? 100 - winPct(cp) : winPct(cp);
    const best = eb.pv[0], isBest = after.uci === best, was = mine(eb.cp);
    // A deeper look after the move can only confirm the best move, never count against it.
    const now = isBest ? Math.max(was, mine(ea.cp)) : Math.min(mine(ea.cp), was + 2);
    let loss = isBest ? 0 : Math.max(0, was - now);
    const signed = turn ? -1 : 1, myMate = eb.mate * signed > 0, keepsMate = ea.over ? ea.cp * signed > 0 : ea.mate * signed > 0;
    const acc = clamp(103.1668 * Math.exp(-0.04354 * loss) - 3.1669, 0, 100);
    let cls;
    if (Book.knows(after.fen) && loss < 10) cls = 'book';
    else if (eb.only) cls = 'forced';
    else if (/#$/.test(after.san)) cls = 'best';
    else if (loss >= 20) cls = prevLoss >= 15 && was > 65 && now > 35 ? 'miss' : 'blunder';
    else if (loss >= 10) cls = prevLoss >= 10 && was > 60 ? 'miss' : 'mistake';
    else if (!isBest && myMate && !keepsMate && Math.abs(eb.mate) <= 4) cls = 'miss';
    else if (loss >= 5) cls = 'inaccuracy';
    else {
      const p = new C.Position(before.fen), m = p.parse(after.uci), alt = eb.alt ? mine(eb.alt.cp) : 0;
      const gap = isBest && eb.alt ? was - alt : 0;
      if (loss < 1.5 && now > 45 && alt < 96 && this.sacrifice(p, m)) cls = 'brilliant';
      else if (gap > 12 && now > 40 && !this.obvious(p, m, before)) cls = 'great';
      else cls = isBest || loss < 0.4 ? 'best' : loss < 2.5 ? 'strong' : 'good';
    }
    return { cls, loss, acc };
  },

  // Does the move knowingly leave a piece (not just a pawn) to be taken?
  sacrifice(p, m) {
    if (m & C.CASTLE || C.promo(m)) return false;
    const us = p.turn, t = p.board[C.from(m)] & 7, won = p.board[C.to(m)] & 7;
    if (t === C.KING) return false;
    const already = new Map();
    this.pieces(p, us).forEach(s => already.set(s, p.swap(s, us ^ 1)));
    if (!p.make(m)) return false;
    let risk = 0;
    if (!p.inCheck() || p.legal().some(x => p.board[C.to(x)])) {
      this.pieces(p, us).forEach(s => {
        const v = p.board[s] & 7;
        if (v < 2 || v > 5) return;
        const cost = p.swap(s, us ^ 1), taker = p.cheapest(s, us ^ 1);
        // The capture has to be legal to count as an offer.
        if (cost >= 180 && taker >= 0 && p.legal().some(x => C.to(x) === s) && (s === C.to(m) || (already.get(s) || 0) < cost)) risk = Math.max(risk, cost);
      });
    }
    p.undo();
    return risk - C.VALUE[won] >= 120;
  },
  // Recaptures and grabbing loose pieces are good, not great.
  obvious(p, m, node) {
    const cap = p.board[C.to(m)] & 7;
    if (cap && node.uci && node.uci.slice(2, 4) === C.sqName(C.to(m))) return true;
    return !!cap && p.see(m) >= 180;
  },
  pieces(p, c) { const o = []; for (let i = 0; i < p.count[c]; i++) o.push(p.list[c * 16 + i]); return o; },

  // Volatility-weighted mean blended with the harmonic mean, so one blunder in a
  // tense position hurts more than one in a dead-won game.
  total(evals, acc, side, nodes) {
    const first = nodes[0].fen.split(' ')[1] === 'b' ? 1 : 0, w = evals.map(e => winPct(e.cp)), span = clamp(Math.round(evals.length / 10), 2, 8);
    let sw = 0, s = 0, inv = 0, n = 0;
    for (let i = 1; i < acc.length; i++) {
      if (((i - 1 + first) & 1) !== side) continue;
      const win = w.slice(Math.max(0, i - span), i + 1), mean = win.reduce((a, b) => a + b, 0) / win.length;
      const k = clamp(Math.sqrt(win.reduce((a, b) => a + (b - mean) ** 2, 0) / win.length), 0.5, 12);
      s += acc[i] * k; sw += k; inv += 1 / Math.max(acc[i], 1); n++;
    }
    return n ? +((s / sw + n / inv) / 2).toFixed(1) : null;
  },

  counts(rv, side, first = 0) {
    const o = {}; for (const k in CLASSES) o[k] = 0;
    rv.cls.forEach((c, i) => { if (i && ((i - 1 + first) & 1) === side) o[c]++; });
    return o;
  },
  // Rough performance estimate from average winning chances given away.
  performance(rv, side, first = 0) {
    const l = rv.loss.filter((_, i) => i && ((i - 1 + first) & 1) === side && rv.cls[i] !== 'book' && rv.cls[i] !== 'forced');
    if (l.length < 8) return null;
    const avg = l.reduce((a, b) => a + b, 0) / l.length;
    return Math.round(clamp(2750 * Math.exp(-0.21 * avg), 150, 2700) / 50) * 50;
  },
  phases(nodes) {
    // 0 opening, 1 middlegame, 2 endgame, by material and move number.
    return nodes.map((n, i) => { const p = new C.Position(n.fen); return p.phase <= 10 ? 2 : i < 20 && p.phase >= 20 ? 0 : 1; });
  },
  keyMoments(rv) {
    return rv.loss.map((l, i) => ({ i, l, c: rv.cls[i] })).filter(x => x.i && (['blunder', 'mistake', 'miss', 'brilliant', 'great'].includes(x.c)))
      .sort((a, b) => (b.l + (b.c === 'brilliant' ? 40 : b.c === 'great' ? 12 : 0)) - (a.l + (a.c === 'brilliant' ? 40 : a.c === 'great' ? 12 : 0))).slice(0, 6).sort((a, b) => a.i - b.i);
  },
};

/* ---------- plain-language commentary ---------- */
const Coach = {
  names: L(['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'], ['', 'pedone', 'cavallo', 'alfiere', 'torre', 'donna', 're']),
  the(t) { return L('the ' + this.names[t], ['', 'il pedone', 'il cavallo', 'l’alfiere', 'la torre', 'la donna', 'il re'][t]); },
  and: L(' and ', ' e '),
  balance(p, c) { let t = 0; for (let k = 0; k < 2; k++) for (const s of Review.pieces(p, k)) t += (k === c ? 1 : -1) * [0, 1, 3, 3, 5, 9, 0][p.board[s] & 7]; return t; },
  sans(fen, ucis, n = 4) {
    const p = new C.Position(fen), out = [];
    for (const u of ucis.slice(0, n)) {
      const m = p.parse(u); if (!m) break;
      const num = p.turn ? (out.length ? '' : p.full + '... ') : p.full + '. ';
      out.push(num + sn(p.san(m))); p.make(m);
    }
    return out.join(' ');
  },
  // Material change for the side to move after a line settles down.
  swing(fen, ucis, max = 8) {
    const p = new C.Position(fen), c = p.turn, start = this.balance(p, c); let val = 0;
    ucis.slice(0, max).forEach((u, i) => { const m = p.parse(u); if (m && p.make(m)) { const d = this.balance(p, c) - start; if (i % 2 || !p.legal().length || i === ucis.length - 1) val = d; } });
    return val;
  },
  worth(v) { v = Math.abs(v); return v >= 8 ? L('a queen', 'una donna') : v >= 5 ? L('a rook', 'una torre') : v >= 3 ? L('a piece', 'un pezzo') : v === 2 ? L('about two pawns’ worth', 'circa due pedoni') : L('a pawn', 'un pedone'); },

  // Pieces of side c that can be taken at a profit.
  loose(p, c) { return Review.pieces(p, c).filter(s => (p.board[s] & 7) !== C.KING && p.swap(s, c ^ 1) >= 100); },
  // What the move does on the board, as short facts, most telling first. `prev` is the node the move is played from.
  facts(p, m, prev) {
    const us = p.turn, them = us ^ 1, a = C.from(m), b = C.to(m), t = p.board[a] & 7, cap = p.board[b] & 7, out = [], at = C.sqName(b);
    const early = p.full <= 12, home = us ? 7 : 0, add = (k, en, it) => out.push({ k, s: L(en, it) });
    if (m & C.CASTLE) { add('castle', 'tucks the king away and brings the rook into play', 'mette al sicuro il re e porta in gioco la torre'); return out; }
    const checked = p.inCheck(), freed = p.swap(a, them), net = cap ? p.see(m) : 0, danger = checked ? [] : this.loose(p, us).filter(s => s !== a), hunters = danger.map(s => p.cheapest(s, them));
    p.make(m);
    if (p.inCheck() && !p.legal().length) { p.undo(); add('mate', 'delivers checkmate', 'dà scacco matto'); return out; }
    const hits = [], safe = p.swap(b, them) < 100;
    for (const s of Review.pieces(p, them)) {
      const v = p.board[s] & 7;
      if (!this.hits(p, b, s)) continue;
      if (v === C.KING) hits.push(C.KING);
      else if (v > 1 && (C.VALUE[v] > C.VALUE[t] + 50 || p.cheapest(s, them) < 0)) hits.push(v);
    }
    if (cap) {
      const back = prev && prev.uci && /x/.test(prev.san) && prev.uci.slice(2, 4) === at, free = p.cheapest(b, them) < 0;
      if (back) add('back', `takes back on ${at}`, `riprende in ${at}`);
      else if (free) add('win', `takes the undefended ${this.names[cap]} on ${at}`, `cattura ${this.the(cap)} ${cap === 4 || cap === 5 ? 'indifesa' : 'indifeso'} in ${at}`);
      else if (net >= 100) add('win', `wins the ${this.names[cap]} on ${at}`, `vince ${this.the(cap)} in ${at}`);
      else if (cap > 1 && net > -80) add('trade', `trades off the ${this.names[cap]} on ${at}`, `cambia ${this.the(cap)} in ${at}`);
      else add('take', `takes the ${this.names[cap]} on ${at}`, `cattura ${this.the(cap)} in ${at}`);
    }
    if (hits.length > 1 && safe) { const [x, y] = hits.sort((x, y) => y - x); add('fork', x === y ? `attacks two ${this.names[x]}s at once` : `forks the ${this.names[x]} and ${this.names[y]}`, x === y ? 'attacca due pezzi insieme' : `attacca insieme ${this.the(x)} e ${this.the(y)}`); }
    else if (hits.includes(C.KING)) add('check', 'gives check', 'dà scacco');
    else if (hits.length && safe) add('hit', 'attacks ' + this.the(hits[0]), 'attacca ' + this.the(hits[0]));
    // A piece that cannot move without exposing something bigger behind it.
    if (safe && t > 2 && t < 6) pin: for (const d of t === 3 ? C.DIAG : t === 4 ? C.ORTHO : C.KING_STEPS) {
      let front = 0;
      for (let q = b + d; !(q & 0x88); q += d) {
        const x = p.board[q]; if (!x) continue;
        if (x >> 3 === us) break;
        if (!front) { front = x & 7; if (front === 6 || front === 1) break; continue; }
        if ((x & 7) === 6 || ((x & 7) === 5 && t !== 5 && front < 5)) { add('pin', `pins the ${this.names[front]} to the ${this.names[x & 7]}`, `inchioda ${this.the(front)} davanti ${['', '', '', '', '', 'alla donna', 'al re'][x & 7]}`); break pin; }
        break;
      }
    }
    if (!p.inCheck()) {
      p.makeNull();
      if (!p.inCheck()) for (const x of p.legal()) { p.make(x); const won = p.inCheck() && !p.legal().length; p.undo(); if (won) { const w = sn(p.san(x)); add('threat', `threatens ${w}`, `minaccia ${w}`); break; } }
      p.undoNull();
    }
    if (!out.some(f => f.k === 'back')) danger.forEach((s, i) => { if ((p.board[s] >> 3) === us && p.swap(s, them) < 100 && !out.some(f => f.k === 'guard')) { const x = p.board[s] & 7, sq = C.sqName(s); hunters[i] === b ? add('guard', `gets rid of the piece attacking the ${this.names[x]} on ${sq}`, `elimina il pezzo che attaccava ${this.the(x)} in ${sq}`) : add('guard', `protects the ${this.names[x]} on ${sq}`, `protegge ${this.the(x)} in ${sq}`); } });
    p.undo();
    if (freed >= 100 && t > 1 && t < 6 && safe && !checked) add('flee', `moves ${this.the(t)} out of danger`, `mette al sicuro ${this.the(t)}`);
    if (C.promo(m)) add('promo', 'promotes to a ' + this.names[C.promo(m)], 'promuove a ' + this.names[C.promo(m)]);
    if (t === 1 && !cap && this.passed(p, a, us) && p.phase <= 14) add('pass', 'pushes a passed pawn closer to queening', 'spinge un pedone passato verso la promozione');
    if (early && (t === 2 || t === 3) && a >> 4 === home) add('develop', 'develops ' + this.the(t), 'sviluppa ' + this.the(t));
    if (early && t === 1 && !cap && [51, 52, 67, 68].includes(b)) add('centre', 'claims space in the centre', 'guadagna spazio al centro');
    if (!out.length && t === 4) { let open = true; for (let r = 0; r < 8; r++) if (p.board[r * 16 + (b & 7)] === (us << 3 | 1)) open = false; if (open) add('file', `puts the rook on the ${'abcdefgh'[b & 7]}-file, clear of its own pawns`, `porta la torre sulla colonna ${'abcdefgh'[b & 7]}, libera da pedoni amici`); }
    if (!out.length && t === 6 && p.phase <= 10) add('king', 'activates the king for the endgame', 'attiva il re per il finale');
    if (!out.length && checked) add('safe', 'gets the king out of check', 'toglie il re dallo scacco');
    return out;
  },
  passed(p, s, us) {
    const f = s & 7, r = s >> 4;
    for (let q = us ? r - 1 : r + 1; q >= 0 && q < 8; q += us ? -1 : 1) for (const g of [f - 1, f, f + 1]) if (g >= 0 && g < 8 && p.board[q * 16 + g] === ((us ^ 1) << 3 | 1)) return false;
    return true;
  },
  join(f, n = 2) { return this.list(f.slice(0, n).map(x => x.s)); },
  list(a) { const z = a[a.length - 1]; return a.length < 2 ? z || '' : a.slice(0, -1).join(', ') + (IT && z[0] === 'e' ? ' ed ' : this.and) + z; },
  // Material for the side to move that the last move of the opponent has just taken.
  debt(before) { if (!before.parent) return 0; const p = new C.Position(before.fen); return Math.max(0, this.balance(new C.Position(before.parent.fen), p.turn) - this.balance(p, p.turn)); },
  // What is wrong with a quiet move that loses no material.
  fault(p, m, q, rm, after) {
    const us = p.turn, t = p.board[C.from(m)] & 7, a = C.from(m), f = C.to(m) & 7, k = p.king[us], home = us ? 7 : 0, rsan = rm ? sn(q.san(rm)) : '';
    const strong = rm ? this.facts(q, rm, after).filter(x => ['fork', 'hit', 'pin', 'threat', 'win'].includes(x.k)) : [];
    if (strong.length) return L(`It allows ${rsan}, which ${strong[0].s}.`, `Permette ${rsan}, che ${strong[0].s}.`);
    if ((p.castle >> (us * 2) & 3) && !(q.castle >> (us * 2) & 3) && !(m & C.CASTLE) && p.phase >= 14) return L('It gives up the right to castle, so the king stays in the middle.', 'Fa perdere l’arrocco e il re resta al centro.');
    if (t === 1 && !p.board[C.to(m)] && p.phase >= 14 && k >> 4 === home && (k & 7) !== 4 && (k & 7) !== 3 && Math.abs((a & 7) - (k & 7)) <= 1) return L('It loosens the pawns in front of the king.', 'Indebolisce i pedoni davanti al re.');
    if (p.full <= 10 && !p.board[C.to(m)] && p.swap(a, us ^ 1) < 100) {
      if (t === 5 && a >> 4 === home) return L('The queen comes out early and can be chased around.', 'La donna esce presto e può essere inseguita.');
      if ((t === 2 || t === 3 || t === 5) && a >> 4 !== home) return L(`It moves ${this.the(t)} again while other pieces are still at home.`, `Muove di nuovo ${this.the(t)} mentre altri pezzi sono ancora fermi.`);
      if (t === 1 && (f < 2 || f > 5)) return L('It spends a move on the edge while the centre and the pieces are waiting.', 'Spende una mossa sul bordo mentre centro e pezzi aspettano.');
    }
    return '';
  },
  // Why the engine prefers its move: what it does, what it prevents and where the line leads.
  // `gain` is the material its line wins, `lost` what the move played gives away.
  reason(p, bm, eb, before, ea, played, gain, lost, close) {
    const us = p.turn, sign = us ? -1 : 1, it = L('it ', ''), f = this.facts(p, bm, before), has = (...k) => f.some(x => k.includes(x.k));
    if (has('mate')) return it + f[0].s;
    if (eb.mate * sign > 0) return L(`it forces mate in ${Math.abs(eb.mate)}`, `porta al matto forzato in ${Math.abs(eb.mate)}`) + (f[0] ? L(`, because it ${f[0].s}`, `, perché ${f[0].s}`) : '');
    const say = f.slice(0, 2).map(x => x.s), reply = ea && ea.pv && ea.pv[0]; let kept = '';
    if (reply && lost >= 1 && !has('guard', 'flee')) {
      const q = new C.Position(played.fen), rm = q.parse(reply), to = C.sqFrom(reply.slice(2, 4)), rs = rm ? sn(q.san(rm)) : '', mine = p.board[to] >> 3 === us ? p.board[to] : 0;
      const quiet = !q.board[to];
      p.make(bm); const now = p.board[to];
      if (rm && !p.inCheck() && (mine || quiet)) {
        if (mine && now === mine && p.swap(to, us ^ 1) < 100) kept = L(`keeps the ${this.names[mine & 7]} on ${C.sqName(to)} protected`, `lascia protetto ${this.the(mine & 7)} in ${C.sqName(to)}`);
        else if (!p.parse(reply)) kept = L(`rules out ${rs}`, `rende impossibile ${rs}`);
      }
      p.undo();
    }
    if (kept) say.push(kept);
    if (gain >= 1 && !has('win', 'promo')) say.push(L(`wins ${this.worth(gain)} in the end`, `alla fine guadagna ${this.worth(gain)}`));
    if (say.length < 2) { const n = this.plan(p, bm, eb.pv); if (n) say.push(n); }
    if (say.length < 2 && lost >= 1 && !kept) say.push(L('loses nothing', 'non perde materiale'));
    if (!say.length && close) return L(`only by a little, ${fmtEval(eb)} against ${fmtEval(ea)}`, `ma di poco, ${fmtEval(eb)} contro ${fmtEval(ea)}`);
    if (!say.length) say.push(L(`keeps the position at ${fmtEval(eb)}${ea ? ' instead of ' + fmtEval(ea) : ''}`, `tiene la posizione a ${fmtEval(eb)}${ea ? ' invece di ' + fmtEval(ea) : ''}`));
    return it + this.list(say.slice(0, 3));
  },
  // The follow-up in the engine's line, when it has a clear point.
  plan(p, m, pv) {
    if (!pv || pv.length < 3 || pv[1].slice(2, 4) === pv[2].slice(2, 4)) return '';
    p.make(m); const r = p.parse(pv[1]); if (!r) { p.undo(); return ''; }
    const replySan = p.san(r); p.make(r);
    const n = p.parse(pv[2]), f = n ? this.facts(p, n, { uci: pv[1], san: replySan }).filter(x => ['mate', 'castle', 'fork', 'pin', 'threat', 'hit', 'win', 'promo'].includes(x.k)) : [], san = n ? sn(p.san(n)) : '';
    p.undo(); p.undo();
    return !f.length ? '' : f[0].k === 'castle' ? L('prepares to castle', 'prepara l’arrocco') : L(`prepares ${san}, which ${f[0].s}`, `prepara ${san}, che ${f[0].s}`);
  },
  // Does the piece on `from` attack `target`?
  hits(p, from, target) {
    const t = p.board[from] & 7, d = target - from, c = p.board[from] >> 3;
    if (t === 1) return d === (c ? -17 : 17) || d === (c ? -15 : 15);
    if (t === 2) return C.KNIGHT_STEPS.includes(d);
    if (t === 6) return C.KING_STEPS.includes(d);
    for (const s of t === 3 ? C.DIAG : t === 4 ? C.ORTHO : C.KING_STEPS)
      for (let q = from + s; !(q & 0x88); q += s) { if (q === target) return true; if (p.board[q]) break; }
    return false;
  },

  // `problem` is what happened, `why` the case for the better move, `text` both together.
  explain(before, after, eb, ea, cls, opening) {
    const p = new C.Position(before.fen), m = p.parse(after.uci), sign = p.turn ? -1 : 1, san = sn(after.san);
    const act = this.join(this.facts(p, m, before)), cap1 = s => s[0].toUpperCase() + s.slice(1);
    const best = eb.pv[0], bm = best && best !== after.uci && p.parse(best), bestSan = bm ? sn(p.san(bm)) : '';
    const say = [], bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(cls), side = c => L(c ? 'Black' : 'White', c ? 'il Nero' : 'il Bianco');
    const gain = bm ? this.swing(before.fen, eb.pv) - this.debt(before) : 0; let why = '', lost = 0;
    if (/#$/.test(san)) return { text: L('Checkmate. Game over.', 'Scacco matto. Partita finita.'), problem: '', why: '', best: null };
    if (cls === 'book') say.push(opening ? L('Theory: ', 'Teoria: ') + opName(opening.name) + '.' : L('Still following known theory.', 'Siamo ancora nella teoria conosciuta.'), act ? cap1(L('it ', '') + act + '.') : '');
    else if (cls === 'forced') say.push(L('There was no other legal move.', 'Non c’erano altre mosse legali.'));
    else if (cls === 'brilliant') { say.push(L(`${san} offers material on purpose.`, `${san} offre materiale di proposito.`), ea.mate * sign > 0 ? L(`The sacrifice forces mate in ${Math.abs(ea.mate)}.`, `Il sacrificio porta al matto in ${Math.abs(ea.mate)}.`) : L('The sacrifice holds up against every reply the engine checked.', 'Il sacrificio regge contro tutte le risposte controllate dal motore.')); }
    else if (cls === 'great') { const alt = eb.alt && p.parse(eb.alt.pv[0]); say.push(L(`The one move that works${act ? ': it ' + act : ''}.`, `L’unica mossa che funziona${act ? ': ' + act : ''}.`), alt ? L(`Next best was ${p.san(alt)}, at ${fmtEval(eb.alt)}.`, `La seconda scelta era ${sn(p.san(alt))}, a ${fmtEval(eb.alt)}.`) : ''); }
    else if (!bad) {
      const plan = act ? '' : this.plan(p, m, best === after.uci ? eb.pv : [after.uci, ...(ea.pv || [])]);
      say.push(act || plan ? `${san} ${act || plan}.` : cls === 'best' ? L('The engine would play the same.', 'Il motore giocherebbe la stessa mossa.') : L('A sensible move that keeps the position steady.', 'Una mossa sensata che mantiene la posizione stabile.'));
    } else {
      const reply = ea.pv && ea.pv[0], q = new C.Position(after.fen), rm = reply && q.parse(reply), rsan = rm ? sn(q.san(rm)) : '';
      // Compare the two lines from the same starting point, so that an even trade never counts as a loss.
      const taken = m & C.EP ? 1 : [0, 1, 3, 3, 5, 9, 0][p.board[C.to(m)] & 7], theirs = ea.pv ? this.swing(after.fen, ea.pv) : 0, ours = this.swing(before.fen, eb.pv), cost = ours - (taken - theirs);
      lost = cost >= 1 && theirs >= 1 ? Math.min(cost, theirs) : 0; const passed = cost >= 1 ? Math.min(cost, ours) : 0;
      const pct = e => Math.round(sign > 0 ? winPct(e.cp) : 100 - winPct(e.cp)) + '%', drop = L(`Winning chances drop from ${pct(eb)} to ${pct(ea)}.`, `Le probabilità di vittoria scendono dal ${pct(eb)} al ${pct(ea)}.`);
      if (ea.over === '1/2-1/2') say.push(L('This ends the game in a draw from a better position.', 'La partita finisce patta da una posizione migliore.'));
      else if (ea.mate * sign < 0 && !(eb.mate * sign < 0)) say.push(L(`This allows mate in ${Math.abs(ea.mate)}, starting with ${rsan}.`, `Permette il matto in ${Math.abs(ea.mate)}, a partire da ${rsan}.`));
      else if (eb.mate * sign > 0 && !(ea.mate * sign > 0)) say.push(L('This lets a forced mate slip.', 'Così sfuma un matto forzato.'));
      else if (lost >= 1 && rm) {
        const on = q.board[C.to(rm)] & 7, f = this.facts(q, rm, null).filter(x => ['fork', 'pin', 'threat', 'hit', 'check'].includes(x.k)), who = side(q.turn);
        say.push(on ? L(`${rsan} takes the ${this.names[on]}, and ${who} wins ${this.worth(lost)}.`, `${rsan} cattura ${this.the(on)} e ${who} guadagna ${this.worth(lost)}.`)
          : L(`After ${rsan}${f[0] ? ', which ' + f[0].s + ',' : ''} ${who} wins ${this.worth(lost)}.`, `Dopo ${rsan}${f[0] ? ', che ' + f[0].s + ',' : ''} ${who} guadagna ${this.worth(lost)}.`));
      } else if (passed >= 1 && gain < 1) say.push(L('It does not win the material back.', 'Non recupera il materiale perso.'));
      else if (passed >= 1) say.push(L(`This passes up ${this.worth(Math.min(passed, gain))}.`, `Così si rinuncia a guadagnare ${this.worth(Math.min(passed, gain))}.`));
      else say.push(this.fault(p, m, q, rm, after) || drop);
    }
    const problem = say.filter(Boolean).join(' ');
    if (bm && (bad || cls === 'good')) why = this.reason(p, bm, eb, before, ea, after, gain, lost, !bad) + '.';
    const lead = why ? (bad ? L(`${bestSan} was better: `, `Era meglio ${bestSan}: `) : L(`${bestSan} was more precise: `, `Più precisa ${bestSan}: `)) + why : '';
    return { text: [problem, lead].filter(Boolean).join(' '), problem, why, lead, best: bm && cls !== 'book' ? { uci: best, san: bestSan, line: this.sans(before.fen, eb.pv, 6) } : null };
  },
};
