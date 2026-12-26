/* Move trees, PGN, and the opening book. */
'use strict';
class GameTree {
  constructor(fen) {
    this.root = { id: 0, fen: fen || C.START, san: '', uci: '', parent: null, kids: [], ply: 0 };
    this.serial = 0; this.tags = {};
  }
  add(node, uci) {
    const p = new C.Position(node.fen), m = p.parse(uci);
    if (!m) return null;
    const u = C.uci(m), old = node.kids.find(k => k.uci === u);
    if (old) return old;
    const san = p.san(m); p.make(m);
    const n = { id: ++this.serial, fen: p.fen(), san, uci: u, parent: node, kids: [], ply: node.ply + 1 };
    node.kids.push(n);
    return n;
  }
  addSans(sans) { let n = this.root; for (const s of sans) { const k = this.add(n, s); if (!k) break; n = k; } return n; }
  main() { const out = [this.root]; let n = this.root; while (n.kids[0]) out.push(n = n.kids[0]); return out; }
  path(node) { const out = []; for (let n = node; n; n = n.parent) out.unshift(n); return out; }
  remove(node) { if (node.parent) node.parent.kids = node.parent.kids.filter(k => k !== node); return node.parent; }
  promote(node) { for (let n = node; n.parent; n = n.parent) n.parent.kids = [n, ...n.parent.kids.filter(k => k !== n)]; }
  pgn(tags = this.tags) {
    const t = { Event: 'Casual game', Site: 'Outpost', Date: '????.??.??', Round: '-', White: 'White', Black: 'Black', Result: '*', ...tags };
    if (this.root.fen !== C.START) { t.SetUp = '1'; t.FEN = this.root.fen; }
    const head = Object.entries(t).map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '')}"]`).join('\n');
    const num = (n, force) => {
      const f = n.parent.fen.split(' ');
      return f[1] === 'w' ? f[5] + '. ' : force ? f[5] + '... ' : '';
    };
    const walk = (n, force) => {
      let s = '';
      while (n.kids.length) {
        const k = n.kids[0];
        s += num(k, force) + k.san + ' '; force = false;
        if (k.note) { s += '{' + k.note.replace(/[{}]/g, '') + '} '; force = true; }
        for (const v of n.kids.slice(1)) { s += '(' + num(v, true) + v.san + ' ' + walk(v, false).trim() + ') '; force = true; }
        n = k;
      }
      return s;
    };
    return head + '\n\n' + walk(this.root, true) + t.Result + '\n';
  }
}

const splitPgn = text => text.replace(/\r/g, '').split(/\n(?=\[Event )/).map(s => s.trim()).filter(Boolean);
function parsePgn(text, bare) {   // bare: a starting position without moves is fine
  const tags = {};
  const body = text.replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k, v) => { tags[k] = v; return ''; });
  const tree = new GameTree(tags.FEN); tree.tags = tags;
  const stack = []; let node = tree.root, count = 0;
  const re = /\{([^}]*)\}|;[^\n]*|\(|\)|\$\d+|1-0|0-1|1\/2-1\/2|\*|\d+\.+|[^\s(){}]+/g;
  for (let x; (x = re.exec(body));) {
    const t = x[0];
    if (t[0] === '{') { const c = x[1].replace(/\[%[^\]]*\]/g, '').trim(); const k = /\[%clk (\d+):(\d+):([\d.]+)\]/.exec(x[1]); if (c) node.note = c; if (k) node.clk = (+k[1] * 3600 + +k[2] * 60 + +k[3]) * 1000; }
    else if (t === '(') { stack.push(node); node = node.parent || node; }
    else if (t === ')') node = stack.pop() || node;
    else if (/^(;|\$|\d+\.|\.+$|e\.p\.$|\*$|1-0$|0-1$|1\/2)/.test(t)) { if (/^(1-0|0-1|1\/2-1\/2)$/.test(t) && !tags.Result) tags.Result = t; }
    else {
      const k = tree.add(node, t);
      if (!k) throw new Error(L(`“${t}” after move ${count} is not a legal move.`, `«${t}», dopo ${count} mosse, non è una mossa legale.`));
      node = k; if (!stack.length) count++;
    }
  }
  if (!count && !(bare && tags.FEN)) throw new Error('No moves found in that PGN.');
  return tree;
}

const Book = {
  build() {
    if (this.names) return;
    this.names = new Map(); this.next = new Map();
    const p = new C.Position();
    OPENING_LINES.forEach(o => {
      p.load(C.START); o.sans = o.moves;
      o.moves.forEach(s => {
        const key = p.key(), m = p.parse(s), u = C.uci(m);
        let e = this.next.get(key); if (!e) this.next.set(key, e = new Map());
        const hit = e.get(u); if (hit) hit.n++; else e.set(u, { uci: u, san: p.san(m), n: 1 });
        p.make(m);
      });
      if (!this.names.has(p.key())) this.names.set(p.key(), o);
    });
  },
  key: fen => fen.split(' ').slice(0, 4).join(' '),
  name(fen) { this.build(); return this.names.get(this.key(fen)); },
  moves(fen) { this.build(); const e = this.next.get(this.key(fen)); return e ? [...e.values()].sort((a, b) => b.n - a.n) : []; },
  knows(fen) { this.build(); const k = this.key(fen); return this.next.has(k) || this.names.has(k); },
  // Deepest named opening along a list of nodes.
  classify(nodes) { let hit = null; for (const n of nodes) hit = this.name(n.fen) || hit; return hit; },
};

function gameTree(g) {
  const t = new GameTree(g.start); t.addSans(g.moves);
  t.tags = { Event: g.event || 'Casual game', Date: dayKey(new Date(g.date)).replace(/-/g, '.'), White: g.white, Black: g.black, Result: g.result };
  if (g.whiteElo) t.tags.WhiteElo = g.whiteElo; if (g.blackElo) t.tags.BlackElo = g.blackElo;
  return t;
}
function hash(s) { let x = 5381; for (let i = 0; i < s.length; i++) x = (x * 33 ^ s.charCodeAt(i)) >>> 0; return x.toString(36); }
function gameFromPgn(text, me) {
  const t = parsePgn(text), g = t.tags, nodes = t.main();
  const d = (g.UTCDate || g.Date || '').replace(/\./g, '-'), when = Date.parse(d + 'T' + (g.UTCTime || '12:00:00'));
  const mine = me && me.toLowerCase();
  const o = Book.classify(nodes);
  return {
    id: 'i' + hash((g.White || '') + (g.Black || '') + d + (g.UTCTime || '') + nodes.map(n => n.san).join('')),
    date: when || Date.now(), white: g.White || 'White', black: g.Black || 'Black', whiteElo: +g.WhiteElo || null, blackElo: +g.BlackElo || null,
    result: g.Result || '*', reason: (g.Termination || '').toLowerCase(), event: g.Event, tc: g.TimeControl,
    start: g.FEN || null, moves: nodes.slice(1).map(n => n.san), source: 'import', opening: o ? o.name : null,
    you: mine && (g.White || '').toLowerCase() === mine ? 'w' : mine && (g.Black || '').toLowerCase() === mine ? 'b' : null,
  };
}
