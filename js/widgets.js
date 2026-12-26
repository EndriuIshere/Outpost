/* Pieces of interface shared by several pages. */
'use strict';
class EvalBar {
  constructor() { this.fill = h('i'); this.txt = h('b'); this.el = h('div.evalbar', { role: 'img', 'aria-label': 'Evaluation' }, this.fill, this.txt); }
  flip(flipped) { this.set(this.last, flipped); }
  set(e, flipped) {
    this.last = e;
    this.el.classList.toggle('flipped', !!flipped);
    if (!e) { this.fill.style.transform = 'scaleY(.5)'; this.fill.style.setProperty('--p', .5); this.txt.textContent = ''; return; }
    const w = e.over ? (e.cp > 0 ? 100 : e.cp < 0 ? 0 : 50) : e.mate ? (e.mate > 0 ? 100 : 0) : winPct(e.cp);
    this.fill.style.transform = `scaleY(${clamp(w, 3, 97) / 100})`; this.fill.style.setProperty('--p', clamp(w, 3, 97) / 100);   // lies flat on phones
    this.txt.textContent = fmtEval(e).replace(/^[+−]/, ''); this.txt.className = w >= 50 ? 'w' : 'b';
    this.el.setAttribute('aria-label', L('Evaluation ', 'Valutazione ') + fmtEval(e));
  }
}

class MoveList {
  // tree list with optional classes: { onpick(node), cls(node) }
  constructor(o) { this.o = o; this.el = h('div.moves', { role: 'list', 'aria-label': 'Moves' }); this.map = new Map(); }
  btn(n, text) {
    const k = this.o.cls && this.o.cls(n);
    const b = h('button.mv' + (k ? '.c-' + k : ''), { role: 'listitem', onclick: () => this.o.onpick(n) }, k && !['strong', 'good', 'best', 'forced'].includes(k) ? h('span', { svg: classIcon(k), title: CLASSES[k].label }) : null, text || sn(n.san));
    this.map.set(n, b); return b;
  }
  render(tree) {
    this.map.clear();
    const rows = [], no = n => n.parent.fen.split(' ')[5], white = n => n.parent.fen.split(' ')[1] === 'w';
    let row = null;
    const vary = (n, depth) => {
      const out = h('div.var', { style: { '--d': depth } }); let k = n, first = true;
      while (k) {
        if (white(k) || first) out.append(h('small', no(k) + (white(k) ? '.' : '…')));
        out.append(this.btn(k)); first = false;
        if (k !== n) for (const v of k.parent.kids.slice(1)) out.append(vary(v, depth + 1));   // the caller lists the ones beside n
        k = k.kids[0];
      }
      return out;
    };
    for (let n = tree.root.kids[0]; n; n = n.kids[0]) {
      if (white(n) || !row) { row = h('div.mrow', h('small', no(n))); rows.push(row); if (!white(n)) row.append(h('span.mv.gap', '…')); }
      row.append(this.btn(n));
      if (!white(n)) row = null;
      const alts = n.parent.kids.slice(1);
      if (alts.length) { rows.push(...alts.map(a => vary(a, 0))); row = null; }
    }
    fill(this.el, rows.length ? rows : h('p.mute', this.o.empty || 'No moves yet.'));
  }
  select(n) {
    if (this.cur) { this.cur.classList.remove('on'); this.cur.removeAttribute('aria-current'); }
    const b = this.cur = this.map.get(n);
    if (b) {
      b.classList.add('on'); b.setAttribute('aria-current', 'true');
      const box = this.el, y = b.offsetTop - box.offsetTop;
      if (y < box.scrollTop + 30 || y > box.scrollTop + box.clientHeight - 50) box.scrollTop = y - box.clientHeight / 2;
    } else if (!n || !n.parent) this.el.scrollTop = 0;
  }
}

// Evaluation over the game. Clicking or dragging jumps to a move.
function evalGraph(rv, onpick) {
  const n = rv.evals.length, ys = rv.evals.map(e => 100 - (e.over ? (e.cp > 0 ? 100 : e.cp < 0 ? 0 : 50) : winPct(e.cp))), step = 100 / Math.max(1, n - 1);
  const pts = ys.map((y, i) => (i * step).toFixed(2) + ' ' + y.toFixed(1)).join('L');
  const cursor = h('i.cursor'), tip = h('span.tip');
  const el = h('div.graph', { role: 'img', 'aria-label': 'Evaluation graph for the whole game' });
  el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="M0 100L${pts}L100 100z"/><path class="mid" d="M0 50H100"/><path class="ln" d="M${pts}"/></svg>`;
  rv.cls.forEach((c, i) => { if (['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(c)) el.append(h('i.pt.k-' + c, { style: { left: i * step + '%', top: ys[i] + '%' } })); });
  el.append(cursor, tip);
  const idx = e => { const b = el.getBoundingClientRect(); return clamp(Math.round((e.clientX - b.left) / b.width * (n - 1)), 0, n - 1); };
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); onpick(idx(e)); });
  el.addEventListener('pointermove', e => { const i = idx(e); if (e.buttons) onpick(i); tip.textContent = fmtEval(rv.evals[i]) + (rv.sans && rv.sans[i] ? '  ' + sn(rv.sans[i]) : ''); tip.style.left = clamp(i * step, 8, 92) + '%'; el.classList.add('hot'); });
  el.addEventListener('pointerleave', () => el.classList.remove('hot'));
  return { el, at: i => { cursor.style.left = i * step + '%'; } };
}

// Board column: strips, evaluation bar, board. Used by every board page.
function stage(board, { top, bottom, bar, under } = {}) {
  return h('section.stage' + (bar ? '.has-bar' : ''), { 'aria-label': 'Board' }, top, h('div.boardrow', bar && bar.el, board.el), bottom, under);
}
function navButtons(go, extra) {
  return h('div.controls', iconButton('first', 'First move', () => go('first')), iconButton('prev', 'Previous move', () => go('prev')), iconButton('next', 'Next move', () => go('next')), iconButton('last', 'Last move', () => go('last')), extra);
}
const arrowKeys = go => ({ ArrowLeft: () => go('prev'), ArrowRight: () => go('next'), ArrowUp: () => go('first'), ArrowDown: () => go('last') });
function stepNode(cur, to) {
  if (to === 'prev') return cur.parent || cur;
  if (to === 'next') return cur.kids[0] || cur;
  if (to === 'first') { while (cur.parent) cur = cur.parent; return cur; }
  while (cur.kids[0]) cur = cur.kids[0]; return cur;
}
// Pieces taken so far and the material lead.
function captured(fen, side) {
  const start = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, val = { P: 1, N: 3, B: 3, R: 5, Q: 9 }, have = {}, b = fen.split(' ')[0];
  for (const c of b) have[c] = (have[c] || 0) + 1;
  const mine = k => have[side === 'w' ? k : k.toLowerCase()] || 0, theirs = k => have[side === 'w' ? k.toLowerCase() : k] || 0;
  let lead = 0; const el = h('span.taken');
  for (const k of 'PNBRQ') { lead += (mine(k) - theirs(k)) * val[k]; const gone = Math.max(0, start[k] - theirs(k)); if (gone) el.append(h('span', [...Array(gone)].map(() => h('i.' + (side === 'w' ? 'b' : 'w') + k)))); }
  if (lead > 0) el.append(h('b', '+' + lead));
  return el;
}
function typeMove(onmove) {
  return h('form.typemove', { onsubmit: e => { e.preventDefault(); const i = e.target.elements[0]; if (onmove(unsn(i.value.trim()))) i.value = ''; else toast(L(`“${i.value}” is not a legal move here.`, `«${i.value}» non è una mossa legale qui.`)); } },
    h('input', { id: 'typed-move', 'aria-label': 'Type a move', placeholder: L('Type a move, like Nf3', `Scrivi una mossa, per esempio ${sn('Nf3')}`), autocomplete: 'off', spellcheck: 'false' }));
}
const download = (name, text) => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
const copy = (text, what) => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast(L(what + ' copied.', what + ' copiato.')), () => dialog(L('Copy ', 'Copia ') + what, h('textarea', { rows: 8, readOnly: true, 'aria-label': what }, text), [{ label: 'Close' }]));
