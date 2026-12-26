/* Rules of chess: position, move generation, SAN, FEN.
 *
 * Wrapped in a named function so the engine worker can be built from
 * `ChessCore.toString()`. That keeps the app working from file://, where
 * browsers refuse to load worker scripts by URL.
 */
function ChessCore() {
  'use strict';

  // 0x88 board: square = rank * 16 + file, a1 = 0. Off-board when (sq & 0x88).
  // Pieces: 1..6 = white P N B R Q K, 9..14 = black. Colour = piece >> 3.
  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  const LETTERS = '.PNBRQK..pnbrqk.';
  const KNIGHT_STEPS = [-33, -31, -18, -14, 14, 18, 31, 33];
  const KING_STEPS = [-17, -16, -15, -1, 1, 15, 16, 17];
  const DIAG = [-17, -15, 15, 17];
  const ORTHO = [-16, -1, 1, 16];
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  // Move bits: from 0-6, to 7-13, promotion piece 14-16, then flags.
  const EP = 1 << 17, CASTLE = 1 << 18, DOUBLE = 1 << 19;
  const from = m => m & 127, to = m => (m >> 7) & 127, promo = m => (m >> 14) & 7;

  // Castling rights: 1 = K, 2 = Q, 4 = k, 8 = q.
  const RIGHTS = new Uint8Array(128).fill(15);
  RIGHTS[0] = 13; RIGHTS[7] = 14; RIGHTS[4] = 12;
  RIGHTS[112] = 7; RIGHTS[119] = 11; RIGHTS[116] = 3;

  // Zobrist keys from a fixed-seed generator so hashes are stable between runs.
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return seed | 0;
  };
  const Z_LO = new Int32Array(16 * 128), Z_HI = new Int32Array(16 * 128);
  for (let i = 0; i < Z_LO.length; i++) { Z_LO[i] = rnd(); Z_HI[i] = rnd(); }
  const ZC_LO = new Int32Array(16), ZC_HI = new Int32Array(16);
  const ZE_LO = new Int32Array(128), ZE_HI = new Int32Array(128);
  for (let i = 0; i < 16; i++) { ZC_LO[i] = rnd(); ZC_HI[i] = rnd(); }
  for (let i = 0; i < 128; i++) { ZE_LO[i] = rnd(); ZE_HI[i] = rnd(); }
  const ZT_LO = rnd(), ZT_HI = rnd();

  // Piece-square values, built from simple shape rules rather than a table dump.
  const MG = new Int16Array(16 * 128), EG = new Int16Array(16 * 128);
  const PHASE = [0, 0, 1, 1, 2, 4, 0, 0, 0, 0, 1, 1, 2, 4, 0, 0];
  (function buildTables() {
    const mgVal = [0, 88, 330, 345, 480, 980, 0], egVal = [0, 112, 300, 322, 545, 990, 0];
    const kingHome = [18, 30, 14, -10, 2, -8, 32, 18];
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const cd = Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)) - 0.5;
      const mid = f === 3 || f === 4, wing = f === 2 || f === 5;
      const mg = [0,
        [0, 0, 2, 6, 14, 30, 56, 0][r] + (mid ? [0, -16, 5, 20, 22, 10, 0, 0][r] : wing ? [0, -2, 0, 8, 8, 4, 0, 0][r] : [0, 6, 2, -4, -4, 0, 0, 0][r]) - (f === 5 && r === 2 ? 6 : 0),
        24 - 15 * cd - (r === 0 ? 8 : 0) + ((r === 4 || r === 5) && cd < 2 ? 8 : 0),
        10 - 5 * cd + (f === r || f === 7 - r ? 6 : 0) - (r === 0 ? 8 : 0) + ((f === 1 || f === 6) && r === 1 ? 10 : 0),
        (r === 6 ? 18 : 0) + (r === 0 && (mid || wing) ? 6 : 0),
        2 - 2 * cd - (r > 1 && r < 4 ? 3 : 0),
        r === 0 ? kingHome[f] : -12 - 24 * r - (mid ? 10 : 0)];
      const eg = [0,
        [0, 0, 4, 12, 26, 52, 92, 0][r],
        10 - 10 * cd, 5 - 4 * cd, r === 6 ? 12 : 0, 14 - 9 * cd, 26 - 19 * cd];
      for (let p = 1; p <= 6; p++) {
        const w = r * 16 + f, b = (7 - r) * 16 + f;
        MG[p * 128 + w] = mgVal[p] + mg[p]; EG[p * 128 + w] = egVal[p] + eg[p];
        MG[(p + 8) * 128 + b] = -(mgVal[p] + mg[p]); EG[(p + 8) * 128 + b] = -(egVal[p] + eg[p]);
      }
    }
  })();

  const sqName = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
  const sqFrom = n => (n.charCodeAt(0) - 97) + (n.charCodeAt(1) - 49) * 16;
  const uci = m => sqName(from(m)) + sqName(to(m)) + (promo(m) ? ' pnbrqk'[promo(m)] : '');

  const MAX_PLY = 1200;

  class Position {
    constructor(fen) {
      this.board = new Uint8Array(128);
      this.list = new Uint8Array(32);   // piece squares: white 0-15, black 16-31
      this.slot = new Uint8Array(128);  // square -> index in list
      this.count = new Uint8Array(2);
      this.king = new Uint8Array(2);
      this.uMove = new Int32Array(MAX_PLY); this.uCap = new Uint8Array(MAX_PLY);
      this.uCastle = new Uint8Array(MAX_PLY); this.uEp = new Int16Array(MAX_PLY);
      this.uHalf = new Uint16Array(MAX_PLY);
      this.uLo = new Int32Array(MAX_PLY); this.uHi = new Int32Array(MAX_PLY);
      this.load(fen || START);
    }

    load(fen) {
      const parts = fen.trim().split(/\s+/);
      const rows = parts[0].split('/');
      if (rows.length !== 8) throw new Error('A position needs 8 ranks separated by "/".');
      this.board.fill(0); this.count.fill(0); this.king.fill(255);
      this.mg = 0; this.eg = 0; this.phase = 0; this.lo = 0; this.hi = 0; this.ply = 0;
      rows.forEach((row, i) => {
        let f = 0;
        for (const ch of row) {
          if (ch >= '1' && ch <= '8') { f += +ch; continue; }
          const p = LETTERS.indexOf(ch);
          if (p < 1 || f > 7) throw new Error('Rank ' + (8 - i) + ' is not valid.');
          if ((p & 7) === PAWN && (i === 0 || i === 7)) throw new Error('Pawns cannot stand on the first or last rank.');
          if ((p & 7) === KING && this.king[p >> 3] !== 255) throw new Error('Each side needs exactly one king.');
          this.put(p, (7 - i) * 16 + f); f++;
        }
        if (f !== 8) throw new Error('Rank ' + (8 - i) + ' does not add up to 8 squares.');
      });
      if (this.king[0] === 255 || this.king[1] === 255) throw new Error('Both sides need a king.');
      this.turn = parts[1] === 'b' ? 1 : 0;
      const b = this.board, c = parts[2] || '-';
      this.castle = (c.includes('K') && b[4] === 6 && b[7] === 4 ? 1 : 0) |
        (c.includes('Q') && b[4] === 6 && b[0] === 4 ? 2 : 0) |
        (c.includes('k') && b[116] === 14 && b[119] === 12 ? 4 : 0) |
        (c.includes('q') && b[116] === 14 && b[112] === 12 ? 8 : 0);
      this.ep = -1;
      if (parts[3] && /^[a-h][36]$/.test(parts[3])) {
        const s = sqFrom(parts[3]);
        if (this.epUsable(s)) this.ep = s;
      }
      this.half = Math.max(0, parseInt(parts[4], 10) || 0);
      this.full = Math.max(1, parseInt(parts[5], 10) || 1);
      this.lo ^= ZC_LO[this.castle]; this.hi ^= ZC_HI[this.castle];
      if (this.ep >= 0) { this.lo ^= ZE_LO[this.ep]; this.hi ^= ZE_HI[this.ep]; }
      if (this.turn) { this.lo ^= ZT_LO; this.hi ^= ZT_HI; }
      return this;
    }

    // En passant only counts when a pawn of the side to move can actually take.
    epUsable(s) {
      const pawn = this.turn ? 9 : 1, d = this.turn ? 16 : -16;
      const victim = this.turn ? 1 : 9;
      if (this.board[s] || this.board[s + d] !== victim) return false;
      return (!((s + d - 1) & 0x88) && this.board[s + d - 1] === pawn) ||
             (!((s + d + 1) & 0x88) && this.board[s + d + 1] === pawn);
    }

    put(p, s) {
      const c = p >> 3, i = c * 16 + this.count[c]++;
      if (this.count[c] > 16) throw new Error('Too many pieces for one side.');
      this.board[s] = p; this.list[i] = s; this.slot[s] = i;
      if ((p & 7) === KING) this.king[c] = s;
      const k = p * 128 + s;
      this.lo ^= Z_LO[k]; this.hi ^= Z_HI[k];
      this.mg += MG[k]; this.eg += EG[k]; this.phase += PHASE[p];
    }

    remove(s) {
      const p = this.board[s], c = p >> 3, i = this.slot[s];
      const last = this.list[c * 16 + --this.count[c]];
      this.list[i] = last; this.slot[last] = i; this.board[s] = 0;
      const k = p * 128 + s;
      this.lo ^= Z_LO[k]; this.hi ^= Z_HI[k];
      this.mg -= MG[k]; this.eg -= EG[k]; this.phase -= PHASE[p];
    }

    shift(a, b) {
      const p = this.board[a], i = this.slot[a], k = p * 128 + a, l = p * 128 + b;
      this.board[a] = 0; this.board[b] = p; this.list[i] = b; this.slot[b] = i;
      if ((p & 7) === KING) this.king[p >> 3] = b;
      this.lo ^= Z_LO[k] ^ Z_LO[l]; this.hi ^= Z_HI[k] ^ Z_HI[l];
      this.mg += MG[l] - MG[k]; this.eg += EG[l] - EG[k];
    }

    attacked(s, by) {
      const b = this.board, c = by << 3;
      const pd = by ? 16 : -16;
      let t = s + pd - 1; if (!(t & 0x88) && b[t] === (c | PAWN)) return true;
      t = s + pd + 1; if (!(t & 0x88) && b[t] === (c | PAWN)) return true;
      for (let i = 0; i < 8; i++) {
        t = s + KNIGHT_STEPS[i]; if (!(t & 0x88) && b[t] === (c | KNIGHT)) return true;
        t = s + KING_STEPS[i]; if (!(t & 0x88) && b[t] === (c | KING)) return true;
      }
      for (let i = 0; i < 4; i++) {
        let d = DIAG[i];
        for (t = s + d; !(t & 0x88); t += d) {
          const p = b[t]; if (p) { if (p === (c | BISHOP) || p === (c | QUEEN)) return true; break; }
        }
        d = ORTHO[i];
        for (t = s + d; !(t & 0x88); t += d) {
          const p = b[t]; if (p) { if (p === (c | ROOK) || p === (c | QUEEN)) return true; break; }
        }
      }
      return false;
    }

    inCheck() { return this.attacked(this.king[this.turn], this.turn ^ 1); }

    // Pseudo-legal moves into `out`; returns how many. capsOnly = captures + promotions.
    gen(out, capsOnly) {
      const b = this.board, us = this.turn, base = us * 16, n = this.count[us];
      let k = 0;
      for (let i = 0; i < n; i++) {
        const s = this.list[base + i], type = b[s] & 7;
        if (type === PAWN) {
          const d = us ? -16 : 16, last = us ? 0 : 7, home = us ? 6 : 1;
          let t = s + d;
          if (!b[t]) {
            if (t >> 4 === last) for (let q = QUEEN; q >= KNIGHT; q--) out[k++] = s | t << 7 | q << 14;
            else if (!capsOnly) {
              out[k++] = s | t << 7;
              if (s >> 4 === home && !b[t + d]) out[k++] = s | (t + d) << 7 | DOUBLE;
            }
          }
          for (let e = -1; e <= 1; e += 2) {
            t = s + d + e;
            if (t & 0x88) continue;
            const v = b[t];
            if (v && v >> 3 !== us) {
              if (t >> 4 === last) for (let q = QUEEN; q >= KNIGHT; q--) out[k++] = s | t << 7 | q << 14;
              else out[k++] = s | t << 7;
            } else if (t === this.ep) out[k++] = s | t << 7 | EP;
          }
        } else if (type === KNIGHT || type === KING) {
          const steps = type === KNIGHT ? KNIGHT_STEPS : KING_STEPS;
          for (let j = 0; j < 8; j++) {
            const t = s + steps[j];
            if (t & 0x88) continue;
            const v = b[t];
            if (v ? v >> 3 !== us : !capsOnly) out[k++] = s | t << 7;
          }
          if (type === KING && !capsOnly) {
            const r = this.castle >> (us * 2) & 3, home = us * 112;
            if (r && !this.attacked(home + 4, us ^ 1)) {
              if (r & 1 && !b[home + 5] && !b[home + 6] && !this.attacked(home + 5, us ^ 1))
                out[k++] = s | (home + 6) << 7 | CASTLE;
              if (r & 2 && !b[home + 3] && !b[home + 2] && !b[home + 1] && !this.attacked(home + 3, us ^ 1))
                out[k++] = s | (home + 2) << 7 | CASTLE;
            }
          }
        } else {
          for (let set = 0; set < 2; set++) {
            if (set ? type === BISHOP : type === ROOK) continue;
            const dirs = set ? ORTHO : DIAG;
            for (let j = 0; j < 4; j++) {
              const d = dirs[j];
              for (let t = s + d; !(t & 0x88); t += d) {
                const v = b[t];
                if (v) { if (v >> 3 !== us) out[k++] = s | t << 7; break; }
                if (!capsOnly) out[k++] = s | t << 7;
              }
            }
          }
        }
      }
      return k;
    }

    // Plays a pseudo-legal move. Returns false (already undone) if it leaves the king in check.
    make(m) {
      const u = this.ply++, a = from(m), b = to(m), us = this.turn, piece = this.board[a];
      this.uMove[u] = m; this.uCastle[u] = this.castle; this.uEp[u] = this.ep;
      this.uHalf[u] = this.half; this.uLo[u] = this.lo; this.uHi[u] = this.hi;
      let cap = 0;
      if (m & EP) { cap = us ? 1 : 9; this.remove(b + (us ? 16 : -16)); }
      else if (this.board[b]) { cap = this.board[b]; this.remove(b); }
      this.uCap[u] = cap;
      this.shift(a, b);
      if (promo(m)) { this.remove(b); this.put(us << 3 | promo(m), b); }
      else if (m & CASTLE) { if ((b & 7) === 6) this.shift(b + 1, b - 1); else this.shift(b - 2, b + 1); }
      if (this.ep >= 0) { this.lo ^= ZE_LO[this.ep]; this.hi ^= ZE_HI[this.ep]; this.ep = -1; }
      const nc = this.castle & RIGHTS[a] & RIGHTS[b];
      if (nc !== this.castle) {
        this.lo ^= ZC_LO[this.castle] ^ ZC_LO[nc]; this.hi ^= ZC_HI[this.castle] ^ ZC_HI[nc];
        this.castle = nc;
      }
      this.half = cap || (piece & 7) === PAWN ? 0 : this.half + 1;
      if (us) this.full++;
      this.turn = us ^ 1; this.lo ^= ZT_LO; this.hi ^= ZT_HI;
      if (m & DOUBLE) {
        const e = (a + b) >> 1;
        if (this.epUsable(e)) { this.ep = e; this.lo ^= ZE_LO[e]; this.hi ^= ZE_HI[e]; }
      }
      if (this.attacked(this.king[us], us ^ 1)) { this.undo(); return false; }
      return true;
    }

    undo() {
      const u = --this.ply, m = this.uMove[u], a = from(m), b = to(m), us = this.turn ^ 1;
      this.turn = us; if (us) this.full--;
      if (promo(m)) { this.remove(b); this.put(us << 3 | PAWN, b); }
      else if (m & CASTLE) { if ((b & 7) === 6) this.shift(b - 1, b + 1); else this.shift(b + 1, b - 2); }
      this.shift(b, a);
      if (this.uCap[u]) this.put(this.uCap[u], m & EP ? b + (us ? 16 : -16) : b);
      this.castle = this.uCastle[u]; this.ep = this.uEp[u]; this.half = this.uHalf[u];
      this.lo = this.uLo[u]; this.hi = this.uHi[u];
    }

    makeNull() {
      const u = this.ply++;
      this.uMove[u] = 0; this.uEp[u] = this.ep; this.uHalf[u] = this.half; this.uCastle[u] = this.castle;
      this.uLo[u] = this.lo; this.uHi[u] = this.hi;
      if (this.ep >= 0) { this.lo ^= ZE_LO[this.ep]; this.hi ^= ZE_HI[this.ep]; this.ep = -1; }
      this.turn ^= 1; this.lo ^= ZT_LO; this.hi ^= ZT_HI; this.half++;
    }

    undoNull() {
      const u = --this.ply;
      this.turn ^= 1; this.ep = this.uEp[u]; this.half = this.uHalf[u];
      this.lo = this.uLo[u]; this.hi = this.uHi[u];
    }

    legal() {
      const buf = new Int32Array(256), n = this.gen(buf, false), out = [];
      for (let i = 0; i < n; i++) if (this.make(buf[i])) { this.undo(); out.push(buf[i]); }
      return out;
    }

    repeats() {
      let n = 0;
      for (let i = this.ply - 2, end = Math.max(0, this.ply - this.half); i >= end; i -= 2)
        if (this.uLo[i] === this.lo && this.uHi[i] === this.hi) n++;
      return n;
    }

    bareDraw() {
      const n = this.count[0] + this.count[1];
      if (n === 2) return true;
      if (n > 4) return false;
      const minors = [];
      for (let c = 0; c < 2; c++) for (let i = 0; i < this.count[c]; i++) {
        const s = this.list[c * 16 + i], t = this.board[s] & 7;
        if (t === KING) continue;
        if (t !== KNIGHT && t !== BISHOP) return false;
        minors.push({ c, t, shade: (s + (s >> 4)) & 1 });
      }
      if (minors.length === 1) return true;
      const [x, y] = minors;
      return x.t === BISHOP && y.t === BISHOP && x.c !== y.c && x.shade === y.shade;
    }

    // null while the game is on, else { result, reason }.
    outcome() {
      if (!this.legal().length)
        return this.inCheck()
          ? { result: this.turn ? '1-0' : '0-1', reason: 'checkmate' }
          : { result: '1/2-1/2', reason: 'stalemate' };
      if (this.bareDraw()) return { result: '1/2-1/2', reason: 'insufficient material' };
      if (this.half >= 100) return { result: '1/2-1/2', reason: 'the fifty-move rule' };
      if (this.repeats() >= 2) return { result: '1/2-1/2', reason: 'threefold repetition' };
      return null;
    }

    // Least valuable attacker of s for side c, or -1.
    cheapest(s, c) {
      const b = this.board, k = c << 3, pd = c ? 16 : -16;
      let t = s + pd - 1; if (!(t & 0x88) && b[t] === (k | PAWN)) return t;
      t = s + pd + 1; if (!(t & 0x88) && b[t] === (k | PAWN)) return t;
      for (let i = 0; i < 8; i++) { t = s + KNIGHT_STEPS[i]; if (!(t & 0x88) && b[t] === (k | KNIGHT)) return t; }
      let queen = -1, rook = -1;
      for (let i = 0; i < 4; i++) {
        for (t = s + DIAG[i]; !(t & 0x88); t += DIAG[i]) if (b[t]) {
          if (b[t] === (k | BISHOP)) return t;
          if (b[t] === (k | QUEEN)) queen = t; break;
        }
        for (t = s + ORTHO[i]; !(t & 0x88); t += ORTHO[i]) if (b[t]) {
          if (b[t] === (k | ROOK)) rook = t; else if (b[t] === (k | QUEEN)) queen = t; break;
        }
      }
      if (rook >= 0) return rook;
      if (queen >= 0) return queen;
      for (let i = 0; i < 8; i++) { t = s + KING_STEPS[i]; if (!(t & 0x88) && b[t] === (k | KING)) return t; }
      return -1;
    }

    // Material side c can win by starting a capture sequence on s.
    swap(s, c) {
      const a = this.cheapest(s, c);
      if (a < 0) return 0;
      const b = this.board, victim = b[s], p = b[a];
      if ((victim & 7) === KING) return 20000;
      b[a] = 0; b[s] = p;
      const gain = VALUE[victim & 7] - this.swap(s, c ^ 1);
      b[a] = p; b[s] = victim;
      return gain > 0 ? gain : 0;
    }

    // Static exchange result of playing capture (or quiet) move m.
    see(m) {
      const b = this.board, a = from(m), t = to(m), p = b[a], victim = b[t], us = this.turn;
      b[a] = 0; b[t] = p;
      const r = (m & EP ? 100 : VALUE[victim & 7]) - this.swap(t, us ^ 1);
      b[a] = p; b[t] = victim;
      return r;
    }

    san(m, legal) {
      const a = from(m), b = to(m), t = this.board[a] & 7;
      let s;
      if (m & CASTLE) s = (b & 7) === 6 ? 'O-O' : 'O-O-O';
      else {
        const x = this.board[b] || m & EP ? 'x' : '';
        if (t === PAWN) s = (x ? 'abcdefgh'[a & 7] + 'x' : '') + sqName(b) + (promo(m) ? '=' + LETTERS[promo(m)] : '');
        else {
          let dis = '';
          const rivals = (legal || this.legal()).filter(o => to(o) === b && from(o) !== a && this.board[from(o)] === this.board[a]);
          if (rivals.length) {
            if (!rivals.some(o => (from(o) & 7) === (a & 7))) dis = sqName(a)[0];
            else if (!rivals.some(o => from(o) >> 4 === a >> 4)) dis = sqName(a)[1];
            else dis = sqName(a);
          }
          s = LETTERS[t] + dis + x + sqName(b);
        }
      }
      if (this.make(m)) {
        if (this.inCheck()) s += this.legal().length ? '+' : '#';
        this.undo();
      }
      return s;
    }

    // Accepts SAN (loosely) or coordinate notation. Returns a move or 0.
    parse(str) {
      const legal = this.legal();
      const raw = str.replace(/[+#!?]/g, '').replace(/0/g, 'O');
      if (/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(str)) return legal.find(m => uci(m) === str) || 0;
      if (/^O-O(-O)?$/.test(raw)) return legal.find(m => m & CASTLE && ((to(m) & 7) === 6) === (raw === 'O-O')) || 0;
      const x = /^([NBRQK])?([a-h])?([1-8])?[x:-]?([a-h][1-8])(?:=?([NBRQnbrq]))?$/.exec(raw);
      if (!x) return 0;
      const type = x[1] ? LETTERS.indexOf(x[1]) : PAWN, target = sqFrom(x[4]);
      const want = x[5] ? LETTERS.indexOf(x[5].toUpperCase()) : 0;
      const hits = legal.filter(m => to(m) === target && (this.board[from(m)] & 7) === type &&
        (!x[2] || (from(m) & 7) === x[2].charCodeAt(0) - 97) && (!x[3] || from(m) >> 4 === +x[3] - 1) &&
        (promo(m) === want || (!want && promo(m) === QUEEN)));
      return hits[0] || 0;
    }

    fen() {
      let s = '';
      for (let r = 7; r >= 0; r--) {
        let gap = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.board[r * 16 + f];
          if (!p) { gap++; continue; }
          if (gap) { s += gap; gap = 0; }
          s += LETTERS[p];
        }
        if (gap) s += gap;
        if (r) s += '/';
      }
      const c = (this.castle & 1 ? 'K' : '') + (this.castle & 2 ? 'Q' : '') + (this.castle & 4 ? 'k' : '') + (this.castle & 8 ? 'q' : '');
      return s + (this.turn ? ' b ' : ' w ') + (c || '-') + ' ' + (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
    }

    // Position identity without the clocks.
    key() { return this.fen().split(' ').slice(0, 4).join(' '); }
  }

  const VALUE = [0, 100, 320, 330, 500, 950, 20000];

  return {
    Position, START, VALUE, LETTERS, from, to, promo, uci, sqName, sqFrom,
    PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, EP, CASTLE, DOUBLE,
    KNIGHT_STEPS, KING_STEPS, DIAG, ORTHO,
  };
}
