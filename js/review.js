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
  start(nodes, level, onProgress) {
    const [base, depth] = this.budgets[level] || this.budgets.standard;
    const jobs = nodes.map(n => {
      const p = new C.Position(n.fen), over = p.outcome();
      if (over && /checkmate|stalemate|insufficient/.test(over.reason)) return { skip: { over: over.result, lines: [] } };
      return { fen: n.fen, opts: { time: Book.knows(n.fen) ? base * 0.5 : base, lines: 2, depth } };
    });
    let n = 0;
    const b = Engine.batch(jobs, i => onProgress && onProgress(++n / jobs.length, i));
    return { cancel: b.cancel, done: b.done.then(raw => this.judge(nodes, raw)) };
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
    else if (myMate && !keepsMate && Math.abs(eb.mate) <= 4) cls = 'miss';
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

  // What the move does on the board, as a list of short facts.
  traits(p, m) {
    const us = p.turn, them = us ^ 1, a = C.from(m), b = C.to(m), t = p.board[a] & 7, cap = p.board[b] & 7, out = [];
    const early = p.full <= 12, home = us ? 7 : 0;
    if (m & C.CASTLE) return [L('tucks the king away and brings the rook into play', 'mette al sicuro il re e porta in gioco la torre')];
    const freed = p.swap(a, them);
    p.make(m);
    const mated = p.inCheck() && !p.legal().length;
    if (mated) { p.undo(); return [L('delivers checkmate', 'dà scacco matto')]; }
    const hits = [];
    for (const s of Review.pieces(p, them)) {
      const v = p.board[s] & 7;
      if (!this.hits(p, b, s)) continue;
      if (v === C.KING) hits.push(C.KING);
      else if (v > 1 && (C.VALUE[v] > C.VALUE[t] + 50 || p.cheapest(s, them) < 0)) hits.push(v);
    }
    const safe = p.swap(b, them) < 100;
    if (cap) out.push(L(`takes the ${this.names[cap]} on ${C.sqName(b)}`, `cattura ${this.the(cap)} in ${C.sqName(b)}`));
    if (hits.length > 1 && safe) out.push(L('forks the ', 'fa una forchetta su ') + hits.sort((x, y) => y - x).slice(0, 2).map(v => this.names[v]).join(this.and));
    else if (hits.includes(C.KING)) out.push(L('gives check', 'dà scacco'));
    else if (hits.length && safe) out.push(L('attacks ', 'attacca ') + this.the(hits[0]));
    p.undo();
    if (freed >= 100 && t > 1 && safe) out.push(L(`moves ${this.the(t)} out of danger`, `mette al sicuro ${this.the(t)}`));
    if (C.promo(m)) out.push(L('promotes to a ', 'promuove a ') + this.names[C.promo(m)]);
    if (!out.length && early && (t === 2 || t === 3) && a >> 4 === home) out.push(L('develops ', 'sviluppa ') + this.the(t));
    if (!out.length && early && t === 1 && [51, 52, 67, 68].includes(b)) out.push(L('claims space in the centre', 'guadagna spazio al centro'));
    if (!out.length && t === 4) { let open = true; for (let r = 0; r < 8; r++) if (p.board[r * 16 + (b & 7)] === (us << 3 | 1)) open = false; if (open) out.push(L(`puts the rook on the ${'abcdefgh'[b & 7]}-file, clear of its own pawns`, `porta la torre sulla colonna ${'abcdefgh'[b & 7]}, libera da pedoni amici`)); }
    if (!out.length && t === 6 && p.phase <= 10) out.push(L('activates the king for the endgame', 'attiva il re per il finale'));
    return out;
  },
  hits(p, from, target) {
    const t = p.board[from] & 7, d = target - from, c = p.board[from] >> 3;
    if (t === 1) return d === (c ? -17 : 17) || d === (c ? -15 : 15);
    if (t === 2) return C.KNIGHT_STEPS.includes(d);
    if (t === 6) return C.KING_STEPS.includes(d);
    for (const s of t === 3 ? C.DIAG : t === 4 ? C.ORTHO : C.KING_STEPS)
      for (let q = from + s; !(q & 0x88); q += s) { if (q === target) return true; if (p.board[q]) break; }
    return false;
  },

  explain(before, after, eb, ea, cls, opening) {
    const p = new C.Position(before.fen), m = p.parse(after.uci), sign = p.turn ? -1 : 1, san = sn(after.san);
    const does = this.traits(p, m), act = does.length ? does.slice(0, 2).join(this.and) : '', cap1 = s => s[0].toUpperCase() + s.slice(1);
    const best = eb.pv[0], bm = best && p.parse(best), bestSan = bm ? sn(p.san(bm)) : '', bestDoes = bm ? this.traits(p, bm) : [];
    const say = [], bad = ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(cls);
    if (/#$/.test(san)) return { text: L('Checkmate. Game over.', 'Scacco matto. Partita finita.'), best: null };
    if (cls === 'book') say.push(opening ? L('Theory: ', 'Teoria: ') + opName(opening.name) + '.' : L('Still following known theory.', 'Siamo ancora nella teoria conosciuta.'), act ? cap1(L('it ', '') + act + '.') : '');
    else if (cls === 'forced') say.push(L('There was no other legal move.', 'Non c’erano altre mosse legali.'));
    else if (cls === 'brilliant') { say.push(L(`${san} offers material on purpose.`, `${san} offre materiale di proposito.`), ea.mate * sign > 0 ? L(`The sacrifice forces mate in ${Math.abs(ea.mate)}.`, `Il sacrificio porta al matto in ${Math.abs(ea.mate)}.`) : L('The sacrifice holds up against every reply the engine checked.', 'Il sacrificio regge contro tutte le risposte controllate dal motore.')); }
    else if (cls === 'great') { const alt = eb.alt && p.parse(eb.alt.pv[0]); say.push(L(`The one move that works${act ? ': it ' + act : ''}.`, `L’unica mossa che funziona${act ? ': ' + act : ''}.`), alt ? L(`Next best was ${p.san(alt)}, at ${fmtEval(eb.alt)}.`, `La seconda scelta era ${sn(p.san(alt))}, a ${fmtEval(eb.alt)}.`) : ''); }
    else if (!bad) say.push(act ? `${san} ${act}.` : cls === 'best' ? L('The engine would play the same.', 'Il motore giocherebbe la stessa mossa.') : L('A sensible move that keeps the position steady.', 'Una mossa sensata che mantiene la posizione stabile.'));
    else {
      const reply = ea.pv && ea.pv[0], q = new C.Position(after.fen), rm = reply && q.parse(reply), rsan = rm ? sn(q.san(rm)) : '';
      const lost = ea.pv ? this.swing(after.fen, ea.pv) : 0, bestGain = this.swing(before.fen, eb.pv);
      if (ea.over === '1/2-1/2') say.push(L('This ends the game in a draw from a better position.', 'La partita finisce patta da una posizione migliore.'));
      else if (ea.mate * sign < 0 && !(eb.mate * sign < 0)) say.push(L(`This allows mate in ${Math.abs(ea.mate)}, starting with ${rsan}.`, `Permette il matto in ${Math.abs(ea.mate)}, a partire da ${rsan}.`));
      else if (eb.mate * sign > 0 && !(ea.mate * sign > 0)) say.push(L(`There was mate in ${Math.abs(eb.mate)} here.`, `Qui c’era il matto in ${Math.abs(eb.mate)}.`));
      else if (lost >= 1 && rm) {
        const on = q.board[C.to(rm)] & 7;
        say.push(on ? L(`${rsan} takes the ${this.names[on]}, and the line wins ${this.worth(lost)}.`, `${rsan} cattura ${this.the(on)} e la variante guadagna ${this.worth(lost)}.`) : L(`After ${rsan} the line wins ${this.worth(lost)} for ${p.turn ? 'White' : 'Black'}.`, `Dopo ${rsan} il ${p.turn ? 'Bianco' : 'Nero'} guadagna ${this.worth(lost)}.`));
      } else if (bestGain >= 1) say.push(L(`This passes up ${this.worth(bestGain)}.`, `Così si rinuncia a guadagnare ${this.worth(bestGain)}.`));
      else say.push(L('Winning chances drop from ', 'Le probabilità di vittoria scendono dal ') + `${Math.round(sign > 0 ? winPct(eb.cp) : 100 - winPct(eb.cp))}% ${L('to', 'al')} ${Math.round(sign > 0 ? winPct(ea.cp) : 100 - winPct(ea.cp))}%.`);
      if (bestSan && best !== after.uci) say.push(L(`${bestSan} was better`, `Era meglio ${bestSan}`) + `${bestDoes.length ? L(': it ', ': ') + bestDoes.slice(0, 2).join(this.and) : ''}.`);
    }
    return { text: say.filter(Boolean).join(' '), best: best && best !== after.uci && cls !== 'book' ? { uci: best, san: bestSan, line: this.sans(before.fen, eb.pv, 6) } : null };
  },
};
