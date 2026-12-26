/* The board: pieces, dragging, arrows, highlights, promotion. */
'use strict';
const BOARD_GRID = h('div', { svg: `<svg class="grid" viewBox="0 0 8 8" aria-hidden="true"><path d="${[...Array(64).keys()].filter(i => ((i & 7) + (i >> 3)) & 1).map(i => `M${i & 7} ${i >> 3}h1v1h-1z`).join('')}"/></svg>` }).firstChild;
class Board {
  // opts: { flipped, onMove(uci), movable: 'w' | 'b' | 'both' | null, premove }
  constructor(opts = {}) {
    this.o = opts; this.flipped = !!opts.flipped; this.movable = opts.movable || null;
    this.pos = new C.Position(); this.els = new Map(); this.marks = []; this.shapes = []; this.pre = null;
    this.squares = h('div.squares'); this.layer = h('div.pieces');
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('viewBox', '0 0 8 8'); this.svg.setAttribute('class', 'arrows'); this.svg.setAttribute('aria-hidden', 'true');
    this.coords = h('div.coords', { 'aria-hidden': 'true' }); this.over = h('div.over');
    this.el = h('div.board', { role: 'img', 'aria-label': 'Chess board' }, BOARD_GRID.cloneNode(true), this.squares, this.coords, this.layer, this.svg, this.over);
    this.el.addEventListener('pointerdown', e => this.down(e));
    this.el.addEventListener('contextmenu', e => e.preventDefault());
    this.drawCoords(); this.set(opts.fen || C.START);
  }
  xy(s) { const f = s & 7, r = s >> 4; return this.flipped ? [7 - f, r] : [f, 7 - r]; }
  at(e) {
    const b = this.el.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / b.width * 8), y = Math.floor((e.clientY - b.top) / b.height * 8);
    return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : this.flipped ? y * 16 + 7 - x : (7 - y) * 16 + x;
  }
  place(el, s) { const [x, y] = this.xy(s); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  drawCoords() {
    const f = this.flipped ? 'hgfedcba' : 'abcdefgh';
    fill(this.coords, [...f].map((c, i) => h('b.f' + (i % 2 ? '' : '.on'), { style: { left: i * 12.5 + '%' } }, c)),
      [...Array(8)].map((_, i) => h('b.r' + (i % 2 ? '.on' : ''), { style: { top: i * 12.5 + '%' } }, this.flipped ? i + 1 : 8 - i)));
  }
  flip(v = !this.flipped) { this.flipped = v; this.drawCoords(); this.els.forEach((el, s) => this.place(el, s)); this.paint(); }

  // Move piece elements to match a position, reusing elements so they glide.
  set(fen, { last = null, instant = false } = {}) {
    if (this.promoting) this.promoting();
    this.pos.load(fen); this.last = last; this.sel = -1;
    const old = this.els, now = new Map(), spare = [], need = [];
    const b = this.pos.board;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) continue;
      const el = old.get(s), k = b[s];
      if (el && el.k === k) { now.set(s, el); this.place(el, s); }   // it may have been dragged away
      else { if (el) spare.push([s, el]); if (k) need.push(s); }
    }
    this.layer.classList.toggle('instant', instant || !Settings.anim);
    for (const s of need) {
      let best = -1, bd = 99;
      spare.forEach(([q, el], i) => { if (el && el.k === b[s]) { const d = Math.abs((q & 7) - (s & 7)) + Math.abs((q >> 4) - (s >> 4)) - (last && last.slice(0, 2) === C.sqName(q) && last.slice(2, 4) === C.sqName(s) ? 50 : 0); if (d < bd) { bd = d; best = i; } } });
      let el;
      if (best >= 0) { el = spare[best][1]; spare[best][1] = null; }
      else { el = h('i.piece.' + pieceClass(b[s])); el.k = b[s]; this.layer.append(el); }
      this.place(el, s); now.set(s, el);
    }
    spare.forEach(([, el]) => el && el.remove());
    this.els = now; this.legal = null; this.badge = null; this.shapes = []; this.auto = [];
    this.paint();
    if (this.pre && this.canMove()) { const m = this.pre; this.pre = null; if (this.moves().some(x => C.uci(x).startsWith(m))) setTimeout(() => this.try(C.sqFrom(m), C.sqFrom(m.slice(2)), true), 30); else this.paint(); }
  }
  moves() { return this.legal || (this.legal = this.pos.legal()); }
  canMove() { return this.movable && (this.movable === 'both' || (this.movable === 'w') === !this.pos.turn); }
  owns(s) { const p = this.pos.board[s]; return p && this.movable && (this.movable === 'both' ? p >> 3 === this.pos.turn : (p >> 3 ? 'b' : 'w') === this.movable); }

  paint() {
    const q = [], mark = (s, c, t) => { const [x, y] = this.xy(s); q.push(h('i.' + c, { style: { left: x * 12.5 + '%', top: y * 12.5 + '%' } }, t || null)); };
    if (this.last) { mark(C.sqFrom(this.last), 'last' + (this.badge ? '.k-' + this.badge.cls : '')); mark(C.sqFrom(this.last.slice(2)), 'last' + (this.badge ? '.k-' + this.badge.cls : '')); }
    if (this.pre) { mark(C.sqFrom(this.pre), 'pre'); mark(C.sqFrom(this.pre.slice(2)), 'pre'); }
    this.marks.forEach(([s, c]) => mark(C.sqFrom(s), c));
    this.shapes.filter(a => a.length === 2).forEach(s => mark(C.sqFrom(s), 'ring'));
    if (this.pos.inCheck()) mark(this.pos.king[this.pos.turn], 'check');
    if (this.sel >= 0) {
      mark(this.sel, 'sel');
      if (this.canMove()) new Set(this.moves().filter(m => C.from(m) === this.sel).map(C.to)).forEach(t => mark(t, this.pos.board[t] ? 'dot.take' : 'dot'));
    }
    fill(this.squares, q); fill(this.over);
    if (this.badge) {
      const [x, y] = this.xy(C.sqFrom(this.badge.sq));
      this.over.append(h('span.badge-pin', { style: { left: clamp(x * 12.5 + 8.6, 0, 94.5) + '%', top: clamp(y * 12.5 - 2.6, 0.4, 95) + '%' }, svg: classIcon(this.badge.cls) }));
    }
    this.drawArrows();
  }
  setMarks(list) { this.marks = list; this.paint(); }
  setBadge(sq, cls) { this.badge = cls ? { sq, cls } : null; this.paint(); }
  setArrows(list) { this.auto = list; this.drawArrows(); }   // [{ uci, kind }]
  drawArrows() {
    const one = (u, kind) => {
      const [x1, y1] = this.xy(C.sqFrom(u)), [x2, y2] = this.xy(C.sqFrom(u.slice(2))), dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
      const ax = x1 + .5 + ux * .3, ay = y1 + .5 + uy * .3, bx = x2 + .5 - ux * .42, by = y2 + .5 - uy * .42, w = .085, p = .24;
      const pt = (x, y, k) => (x - uy * k).toFixed(3) + ' ' + (y + ux * k).toFixed(3);
      return `<path class="${kind}" d="M${pt(ax, ay, w)}L${pt(bx, by, w)} ${pt(bx, by, p)} ${(bx + ux * .34).toFixed(3)} ${(by + uy * .34).toFixed(3)} ${pt(bx, by, -p)} ${pt(bx, by, -w)} ${pt(ax, ay, -w)}z"/>`;
    };
    this.svg.innerHTML = (this.auto || []).map(a => one(a.uci, a.kind)).join('') + this.shapes.filter(s => s.length === 4).map(s => one(s, 'user')).join('');
  }

  down(e) {
    const s = this.at(e);
    if (s < 0 || this.promoting) return;
    if (e.button === 2) {
      const up = v => { const t = this.at(v), a = C.sqName(s) + (t >= 0 && t !== s ? C.sqName(t) : ''); if (t >= 0) this.shapes = this.shapes.includes(a) ? this.shapes.filter(x => x !== a) : [...this.shapes, a]; this.paint(); };
      return addEventListener('pointerup', up, { once: true });
    }
    if (e.button) return;
    if (this.shapes.length) { this.shapes = []; this.paint(); }
    if (this.o.onSquare && this.o.onSquare(C.sqName(s)) === false) return;
    if (this.pre) { this.pre = null; this.paint(); }
    const prev = this.sel;
    if (prev >= 0 && prev !== s && !this.owns(s)) { if (this.try(prev, s)) return; }
    if (!this.owns(s)) { this.sel = -1; return this.paint(); }
    e.preventDefault();
    this.sel = s; this.paint();
    const el = this.els.get(s), box = this.el.getBoundingClientRect(), size = box.width / 8;
    let moved = false;
    const drag = v => {
      if (!moved && Math.hypot(v.clientX - e.clientX, v.clientY - e.clientY) < 4) return;
      if (!moved) { moved = true; el.classList.add('drag'); }
      el.style.transform = `translate(${v.clientX - box.left - size / 2}px,${v.clientY - box.top - size / 2}px)`;
    };
    const drop = v => {
      removeEventListener('pointermove', drag); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop);
      el.classList.remove('drag');
      if (!moved) { if (prev === s) { this.sel = -1; this.paint(); } return; }
      const t = v.type === 'pointercancel' ? -1 : this.at(v);
      if (t < 0 || t === s || !this.try(s, t, true)) this.place(el, s);
    };
    addEventListener('pointermove', drag); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  }

  try(a, b, instant) {
    const u = C.sqName(a) + C.sqName(b);
    if (!this.canMove()) {
      if (!this.o.premove || !this.owns(a)) return false;
      this.pre = u; this.sel = -1; this.place(this.els.get(a), a); this.paint(); return true;
    }
    const hits = this.moves().filter(m => C.from(m) === a && C.to(m) === b);
    if (!hits.length) return false;
    const go = p => { this.sel = -1; this.instantNext = instant; this.o.onMove(u + p); };
    if (hits.length > 1) { if (Settings.autoQueen) go('q'); else this.askPromotion(b, go, () => this.place(this.els.get(a), a)); }
    else go('');
    return true;
  }
  askPromotion(sq, go, cancel) {
    const [x, y] = this.xy(sq), c = this.pos.turn ? 'b' : 'w', down = y === 0;
    const close = () => { this.promoting = null; box.remove(); };
    const box = h('div.promo', { onpointerdown: e => { e.stopPropagation(); if (e.target === box) { close(); cancel(); } } },
      h('div', { style: { left: x * 12.5 + '%', [down ? 'top' : 'bottom']: 0 } },
        ['q', 'n', 'r', 'b'].map(p => h('button.' + c + p.toUpperCase(), { 'aria-label': { q: 'Queen', n: 'Knight', r: 'Rook', b: 'Bishop' }[p], onclick: () => { close(); go(p); } }))));
    this.promoting = close; this.el.append(box);
  }
}
const miniBoard = (fen, flipped, last) => { const b = new Board({ flipped, fen }); if (last) { b.last = last; b.paint(); } b.el.classList.add('mini'); return b.el; };
