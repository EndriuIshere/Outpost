'use strict';
const THEMES = { mate1: 'Mate in 1', mate2: 'Mate in 2', mate3: 'Mate in 3 or more', fork: 'Fork', hanging: 'Loose piece', sacrifice: 'Sacrifice', promotion: 'Promotion', quiet: 'Quiet move', check: 'Opens with check', endgame: 'Endgame', middlegame: 'Middlegame', opening: 'Opening', long: 'Long calculation' };
const PUZZLES = PUZZLE_DATA.map(([fen, line, r, t], i) => ({ id: i, fen, line: line.split(' '), r, t: t.split(' ') }));
function dailyPuzzle() { if (!PUZZLES.length) return null; const pool = PUZZLES.filter(p => p.r >= 900 && p.r <= 1900), list = pool.length ? pool : PUZZLES; return list[parseInt(hash('day' + dayKey()), 36) % list.length]; }

// Positions from your own reviewed games where one move clearly stood out.
function ownPuzzles() {
  const out = [];
  for (const g of Games.all()) {
    if (!g.review || !g.you) continue;
    const nodes = gameTree(g).main(), rv = g.review;
    rv.cls.forEach((c, i) => {
      if (!['blunder', 'mistake', 'miss'].includes(c)) return;
      const turn = nodes[i - 1].fen.split(' ')[1], e = rv.evals[i - 1], a = e.alt;
      if (turn !== g.you || !e.pv.length || !a) return;
      if (Math.abs(winPct(e.cp) - winPct(a.cp)) < 9) return;
      out.push({ id: g.id + '-' + i, fen: nodes[i - 1].fen, line: [e.pv[0]], r: null, t: [], from: `${tr(g.white)} – ${tr(g.black)}, ${L('move', 'mossa')} ${Math.ceil(i / 2)}` });
    });
  }
  return out;
}

/* One puzzle on a board. done(ok) fires once, on the first mistake or on success. */
class Solver {
  constructor({ onDone, onSolved }) {
    this.done = onDone; this.solved = onSolved;
    this.board = new Board({ onMove: u => this.answer(u) }); this.msg = h('div.says', { 'aria-live': 'polite' });
  }
  load(p) {
    this.p = p; this.i = 0; this.failed = false; this.over = false; this.token = {}; this.pos = new C.Position(p.fen);
    const black = this.pos.turn === 1; this.side = black ? 'b' : 'w';
    this.board.marks = []; this.board.flip(black); this.board.movable = this.side; this.board.set(p.fen, { instant: true });
    fill(this.msg, h('span.avatar.you', { class: 'side-' + this.side }), h('p', h('strong', black ? 'Black to play' : 'White to play'), h('br'), 'Find the best move.'));
  }
  answer(u) {
    const m = this.pos.parse(u), want = this.p.line[this.i], san = this.pos.san(m);
    let ok = u === want;
    if (!ok && san.endsWith('#')) ok = true;                       // any mate is a solution
    const token = this.token;
    if (!ok) {
      const p = new C.Position(this.pos.fen()); p.make(p.parse(u));
      this.board.movable = null; this.board.set(p.fen(), { last: u, instant: this.board.instantNext }); this.board.instantNext = false; this.board.setBadge(u.slice(2, 4), 'mistake'); Sound.play('bad');
      if (!this.failed) { this.failed = true; this.done(false); }
      this.say(L(`${san} is not the move.`, `${sn(san)} non è la mossa giusta.`), 'mistake');
      if (!this.rush) setTimeout(() => { if (this.token === token && !this.over) { this.board.movable = this.side; this.board.set(this.pos.fen()); } }, 800);
      return;
    }
    this.step(u, san); this.board.setBadge(u.slice(2, 4), 'best');
    if (this.i >= this.p.line.length || san.endsWith('#')) return this.finish();
    this.board.movable = null; this.say('Right. Keep going.', 'best');
    setTimeout(() => { if (this.token !== token) return; const r = this.p.line[this.i], s = this.pos.san(this.pos.parse(r)); this.board.movable = this.side; this.step(r, s); }, 420);
  }
  step(u, san) { this.pos.make(this.pos.parse(u)); this.i++; Sound.forMove(san); this.board.set(this.pos.fen(), { last: u, instant: this.board.instantNext }); this.board.instantNext = false; }
  finish() {
    this.over = true; this.board.movable = null; if (!this.rush) Sound.play('good');
    this.say(this.failed ? 'That is the solution.' : 'Solved.', this.failed ? 'good' : 'best');
    if (!this.failed) this.done(true); if (this.solved) this.solved(!this.failed);
  }
  hint() { if (!this.over && (this.pos.turn ? 'b' : 'w') === this.side) { this.board.setMarks([[this.p.line[this.i].slice(0, 2), 'ring']]); setTimeout(() => this.board.setMarks([]), 2000); if (!this.failed) { this.failed = true; this.done(false); } } }
  reveal() {
    if (this.over) return; if (!this.failed) { this.failed = true; this.done(false); }
    const token = this.token = {}; this.board.movable = null; this.board.set(this.pos.fen());   // drops a reply still on its way
    const next = () => { if (this.token !== token) return; if (this.i >= this.p.line.length) return this.finish(); const u = this.p.line[this.i]; this.step(u, this.pos.san(this.pos.parse(u))); setTimeout(next, 700); };
    next();
  }
  say(t, cls) { fill(this.msg, h('span.big-ci', { svg: classIcon(cls) }), h('p', t)); }
}

function pagePuzzles(root, params, mode) {
  if (mode === 'daily') return puzzleSession(root, { title: 'Puzzle of the day', next: () => dailyPuzzle(), daily: true });
  if (mode === 'rated') return puzzleSession(root, { title: 'Rated puzzles', rated: true, next: pickRated });
  if (mode === 'mine') return puzzleSession(root, { title: 'From your games', next: cycler(ownPuzzles()), empty: 'Review a few of your own games first. Clear mistakes become puzzles here.' });
  if (mode === 'theme' && THEMES[params.t]) return puzzleSession(root, { title: THEMES[params.t], next: cycler(PUZZLES.filter(p => p.t.includes(params.t))) });
  if (mode === 'rush') return rush(root, ['3', '5', 'survival'].includes(params.m) ? params.m : '3');
  const p = Profile.get(), own = ownPuzzles().length, count = k => PUZZLES.filter(x => x.t.includes(k)).length;
  root.append(h('div.page',
    h('h1', 'Puzzles'),
    h('div.modes',
      h('a.mode.hot', { href: '#/puzzles/rated' }, h('strong', 'Rated'), h('b', p.puzzle), h('span', 'Puzzles that match your level. No daily limit.')),
      h('a.mode', { href: '#/puzzles/rush?m=3' }, h('strong', '3-minute rush'), h('b', p.rush['3'] || 0), h('span', 'Your best score. Three mistakes end it.')),
      h('a.mode', { href: '#/puzzles/rush?m=5' }, h('strong', '5-minute rush'), h('b', p.rush['5'] || 0), h('span', 'Your best score, with more time to think.')),
      h('a.mode', { href: '#/puzzles/rush?m=survival' }, h('strong', 'Survival'), h('b', p.rush.survival || 0), h('span', 'No clock. Go until the third mistake.')),
      h('a.mode', { href: '#/puzzles/mine' }, h('strong', 'From your games'), h('b', own), h('span', 'Mistakes found in games you reviewed.')),
      h('a.mode', { href: '#/puzzles/daily' }, h('strong', 'Today’s puzzle'), h('b', p.days[dayKey()] ? 'Done' : 'New'), h('span', 'The same one all day.'))),
    h('h2', 'By theme'), h('div.chips', Object.entries(THEMES).filter(([k]) => count(k)).map(([k, l]) => h('a', { href: '#/puzzles/theme?t=' + k }, l, h('span', count(k))))),
    h('p.mute', L(`${plural(PUZZLES.length, 'puzzle')}, all made for Outpost from engine games and checked to have a single solution. Best streak: ${p.bestStreak}.`, `${PUZZLES.length} puzzle creati per Outpost da partite del motore, tutti verificati: la soluzione è una sola. Serie migliore: ${p.bestStreak}.`))));
}
function cycler(list) { const q = list.slice().sort(() => Math.random() - .5); let i = 0; return () => q.length ? q[i++ % q.length] : null; }
function pickRated() {
  const p = Profile.get(), seen = new Set(p.seen); let pool = PUZZLES.filter(x => !seen.has(x.id));
  if (pool.length < 5) { Profile.update({ seen: [] }); pool = PUZZLES; }
  return sample(pool.slice().sort((a, b) => Math.abs(a.r - p.puzzle) - Math.abs(b.r - p.puzzle)).slice(0, 8));
}
function puzzleSession(root, o) {
  let cur = o.next();
  if (!cur) return void root.append(h('div.empty', h('h1', o.title), h('p', o.empty || 'No puzzles here yet.'), h('a.btn.primary', { href: '#/puzzles' }, 'All puzzles')));
  const info = h('div.pad'), acts = h('div.row.pad'), trail = h('div.trail', { 'aria-label': 'This session' });
  const s = new Solver({ onDone: ok => {
    const p = Profile.get(), patch = { solved: p.solved + (ok ? 1 : 0), failed: p.failed + (ok ? 0 : 1), streak: ok ? p.streak + 1 : 0, bestStreak: Math.max(p.bestStreak, ok ? p.streak + 1 : 0) };
    if (o.rated) { patch.puzzle = Profile.elo(p.puzzle, cur.r, ok ? 1 : 0, p.solved + p.failed < 20 ? 48 : 20); patch.seen = [...p.seen, cur.id].slice(-2000); }
    if (o.daily && ok) patch.days = { ...p.days, [dayKey()]: 1 };
    Profile.update(patch); trail.append(h('i' + (ok ? '.ok' : '.no'), { svg: icon(ok ? 'check' : 'cross') })); trail.scrollLeft = 1e6;
    draw(o.rated ? patch.puzzle - p.puzzle : 0);
  }, onSolved: () => buttons(true) });
  function draw(d) { const p = Profile.get(); fill(info, h('h1', o.title), o.rated ? h('p.bignum', p.puzzle, d ? h('small' + (d > 0 ? '.up' : '.down'), (d > 0 ? '+' : '−') + Math.abs(d)) : null) : null, h('p.mute', [cur.r && s.over ? L(`Puzzle rated ${cur.r}`, `Difficoltà ${cur.r}`) : '', cur.from || '', p.streak > 1 ? L(`Streak ${p.streak}`, `Serie di ${p.streak}`) : ''].filter(Boolean).join(' · ')), s.over && cur.t.length ? h('div.chips', cur.t.filter(t => THEMES[t]).map(t => h('a', { href: '#/puzzles/theme?t=' + t }, THEMES[t]))) : null); }
  function buttons(over) { fill(acts, over ? [o.daily ? h('a.btn.primary', { href: '#/puzzles/rated' }, 'More puzzles') : button('Next puzzle', next, 'primary'), h('a.btn', { href: '#/analysis?fen=' + encodeURIComponent(cur.fen) }, 'Analyse')] : [button('Hint', () => s.hint()), button('Show solution', () => s.reveal()), o.daily ? null : button('Skip', next)]); if (over) draw(0); }
  function next() { cur = o.next(); s.load(cur); draw(0); buttons(false); }
  root.append(h('div.table', h('div.stagehold', stage(s.board)), h('aside.panel.side', info, s.msg, acts, trail)));
  s.load(cur); draw(0); buttons(false); setKeys({ Enter: () => s.over && !o.daily && next() });
  return () => { s.token = null; };
}
function rush(root, kind) {
  const sorted = PUZZLES.slice().sort((a, b) => a.r - b.r), len = kind === 'survival' ? 0 : +kind * 60000;
  let score, bad, t0, timer, used, playing = false, round = 0;
  const clock = h('p.bignum'), info = h('div.pad'), trail = h('div.trail'), acts = h('div.row.pad');
  const s = new Solver({ onDone: ok => { if (!playing) return; ok ? score++ : bad++; trail.append(h('i' + (ok ? '.ok' : '.no'), { svg: icon(ok ? 'check' : 'cross') })); trail.scrollLeft = 1e6; draw(); if (bad >= 3) return end(); const now = round; setTimeout(() => playing && now === round && next(), ok ? 260 : 700); } });
  s.rush = true;
  const draw = () => fill(info, h('h1', kind === 'survival' ? 'Survival' : L(`${kind}-minute rush`, `Corsa di ${kind} minuti`)), clock, h('p', h('strong', score), L(' solved, ', ' risolti, '), plural(bad, 'mistake')));
  const show = () => { clock.textContent = len ? fmtClock(len - (performance.now() - t0)) : String(score); if (len && performance.now() - t0 > len) end(); };
  function next() { const at = clamp((score + bad) * sorted.length / 60, 0, sorted.length - 1), pool = sorted.filter((p, i) => !used.has(p.id) && Math.abs(i - at) < 14 + sorted.length / 40), p = sample(pool.length ? pool : sorted); used.add(p.id); s.load(p); show(); }
  function start() { round++; score = bad = 0; used = new Set(); playing = true; t0 = performance.now(); trail.textContent = ''; fill(acts, button('End now', end)); draw(); next(); timer = setInterval(show, 100); }
  function end() {
    if (!playing) return; playing = false; clearInterval(timer); s.board.movable = null; s.token = null; Sound.play('end');
    const p = Profile.get(), best = p.rush[kind] || 0; if (score > best) Profile.update({ rush: { ...p.rush, [kind]: score } });
    fill(info, h('h1', score > best ? 'New best score' : 'Rush over'), h('p.bignum', score), h('p.mute', L('Best: ', 'Record: ') + Math.max(best, score))); fill(acts, button('Go again', start, 'primary'), h('a.btn', { href: '#/puzzles' }, 'All puzzles'));
  }
  root.append(h('div.table', h('div.stagehold', stage(s.board)), h('aside.panel.side', info, s.msg, acts, trail)));
  score = bad = 0; t0 = performance.now(); draw(); clock.textContent = len ? fmtClock(len) : tr('No clock');
  fill(s.msg, h('p', 'Solve as many as you can. They get harder as you go.')); fill(acts, button('Start', start, 'primary'));
  return () => { playing = false; clearInterval(timer); s.token = null; };
}
