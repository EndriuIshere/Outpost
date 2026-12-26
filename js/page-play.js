'use strict';
const TIMES = [['1+0', 'Bullet'], ['2+1', 'Bullet'], ['3+0', 'Blitz'], ['3+2', 'Blitz'], ['5+0', 'Blitz'], ['10+0', 'Rapid'], ['15+10', 'Rapid'], ['30+0', 'Classical'], ['none', 'No clock']];

function pagePlay(root, params) {
  if (!params.bot && !params.fen && Store.get('current', null)) return playGame(root, Store.get('current'));
  const s = { bot: 'bramble', you: 'w', tc: '10+0', coach: false, bar: false, mode: 'bot', ...Store.get('setup', {}), start: '' };
  if (params.bot) { s.bot = params.bot; s.mode = 'bot'; }
  if (!botById(s.bot)) s.bot = 'bramble';
  if (params.fen) s.start = params.fen;
  const picked = h('div.picked'), grid = h('div.flock', { role: 'radiogroup', 'aria-label': 'Opponent' });
  const drawPick = () => {
    const b = botById(s.bot);
    fill(picked, s.mode === 'bot' ? [avatar(b, 'big'), h('div', h('h2', b.name), h('p.mute', L(`A ${b.kind}, about ${b.elo}`, `${b.kind[0].toUpperCase() + b.kind.slice(1)}, circa ${b.elo}`)), h('p', b.line))] : h('div', h('h2', 'Two players'), h('p', 'Share this screen and take turns. The board can turn around after each move.')));
    grid.classList.toggle('off', s.mode !== 'bot');
    grid.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x.dataset.id === s.bot && s.mode === 'bot')));
  };
  fill(grid, BOTS.map(b => h('button', { role: 'radio', 'data-id': b.id, onclick: () => { s.bot = b.id; s.mode = 'bot'; mode.replaceWith(mode = modeSeg()); drawPick(); } }, avatar(b), h('strong', b.name), h('span', b.elo))));
  const modeSeg = () => segmented([['bot', 'Against a bird'], ['local', 'Two players']], s.mode, v => { s.mode = v; drawPick(); }, 'Game type');
  let mode = modeSeg();
  const fenIn = h('input', { id: 'start-fen', placeholder: 'Leave empty for the normal start', value: s.start, spellcheck: 'false' });
  const go = () => {
    const fen = fenIn.value.trim();
    if (fen) { try { const p = new C.Position(fen); if (p.outcome()) throw new Error('That position is already over.'); if (p.attacked(p.king[p.turn ^ 1], p.turn)) throw new Error('The side that just moved is in check.'); s.start = p.fen(); } catch (e) { return toast(e.message); } } else s.start = '';
    const { start, ...keep } = s; Store.set('setup', keep);
    const [b, i] = s.tc === 'none' ? [0, 0] : s.tc.split('+').map(Number);
    const g = { mode: s.mode, bot: s.bot, you: s.you === 'r' ? sample(['w', 'b']) : s.you, tc: s.tc, base: b * 60000, inc: i * 1000, clocks: [b * 60000, b * 60000], start: s.start || null, sans: [], helped: s.coach || s.bar, coach: s.coach, bar: s.bar, id: newId() };
    Store.set('current', g); fill(root); swapCleanup(playGame(root, g));
  };
  root.append(h('div.setup',
    h('div', h('h1', 'Choose an opponent'), grid),
    h('div.panel', mode, picked,
      h('div.field', h('span', 'You play'), segmented([['w', 'White'], ['r', 'Random'], ['b', 'Black']], s.you, v => s.you = v, 'Colour')),
      h('div.field', h('label', { for: 'tc' }, 'Time'), h('select', { id: 'tc', onchange: e => s.tc = e.target.value }, TIMES.map(([v, k]) => h('option', { value: v, selected: v === s.tc }, v === 'none' ? tr(k) : `${v.replace('+', ' min + ')} s · ${tr(k)}`)))),
      toggle('Coach comments on each move', s.coach, v => s.coach = v), toggle('Show evaluation bar', s.bar, v => s.bar = v),
      h('details', { open: !!s.start }, h('summary', 'Start from a position'), h('label', { for: 'start-fen' }, 'FEN'), fenIn),
      h('p.mute', 'Games with the coach, the evaluation bar, hints or takebacks do not change your rating.'),
      Store.get('current', null) ? h('p.mute', L('You have a game in progress. Starting a new one replaces it. ', 'Hai una partita in corso. Se ne inizi una nuova, la sostituisce. '), h('a', { href: '#/play' }, 'Continue your game')) : null,
      button('Start game', go, 'primary.wide'))));
  drawPick();
}

function playGame(root, g) {
  const bot = g.mode === 'bot' ? botById(g.bot) : null, runner = new Engine.Runner(), coach = new Engine.Runner(), me = g.you;
  const tree = new GameTree(g.start); let head = tree.addSans(g.sans), view = head, over = null, timer, dead = false, stamp = 0, hintStep = 0, drawAsked = -99;
  const bar = new EvalBar(), live = g.bar ? new LiveAnalysis(r => { if (r.lines[0]) bar.set(r.lines[0], board.flipped); }) : null;
  const board = new Board({ flipped: g.mode === 'bot' && me === 'b', premove: !!bot, onMove: play });
  const list = new MoveList({ onpick: show });
  const strips = { w: h('div.strip'), b: h('div.strip') }, clocks = { w: h('time.clock'), b: h('time.clock') };
  const note = h('div.says', { 'aria-live': 'polite' }), acts = h('div.controls'), side = h('aside.panel.side', { 'aria-label': 'Game' });
  const turn = () => head.fen.split(' ')[1], name = c => bot ? (c === me ? Settings.name : bot.name) : c === 'w' ? 'White' : 'Black';

  function strip(c) {
    fill(strips[c], bot && c !== me ? avatar(bot) : h('span.avatar.you', { class: 'side-' + c }, tr(name(c))[0]),
      h('div', h('strong', tr(name(c)), ' ', h('small', bot ? (c === me ? Profile.get().rating : bot.elo) : '')), captured(view.fen, c)), g.base ? clocks[c] : null);
  }
  const say = (who, text, cls) => fill(note, who === 'bot' && bot ? avatar(bot) : cls ? h('span.big-ci', { svg: classIcon(cls) }) : null, h('p', text));
  function show(n) {
    view = n;
    board.movable = over || n !== head ? null : bot ? me : 'both';
    board.set(n.fen, { last: n.uci || null, instant: board.instantNext }); board.instantNext = false;
    list.select(n); strip('w'); strip('b'); if (live) live.look(n.fen, 1);
  }
  const go = to => { const n = stepNode(view, to); if (n !== view) { if (to === 'next') Sound.forMove(n.san); show(n); } };

  function tick() {
    for (const [i, c] of ['w', 'b'].entries()) {
      const run = !over && turn() === c && head.ply > 0, left = g.clocks[i] - (run && stamp ? performance.now() - stamp : 0);
      clocks[c].textContent = fmtClock(left); clocks[c].classList.toggle('run', run); clocks[c].classList.toggle('low', left < 20000 && g.base >= 60000);
      if (run && left <= 0) {
        g.clocks[i] = 0; const p = new C.Position(head.fen), foe = i ^ 1;
        return finish(p.count[foe] === 1 ? { result: '1/2-1/2', reason: 'time ran out, but there is not enough material to win' } : { result: c === 'w' ? '0-1' : '1-0', reason: 'time' });
      }
    }
  }
  function settle() {   // charge the side to move for the time it used
    const i = turn() === 'w' ? 0 : 1;
    if (g.base && stamp && head.ply > 0) g.clocks[i] += g.inc - (performance.now() - stamp);
    stamp = performance.now();
  }
  // With two players the board can turn to whoever is to move.
  const orient = () => { if (!bot && Store.get('autoflip', false) && board.flipped !== (turn() === 'b')) { board.flip(); layout(); } };
  function play(uci) {
    if (over) return false;
    const before = head, i = turn() === 'w' ? 0 : 1;
    settle();
    const n = tree.add(head, uci); if (!n) return false;
    head = n; g.sans.push(n.san); hintStep = 0; board.marks = [];
    n.clk = g.clocks[i];
    Sound.forMove(n.san); announce(`${tr(name(before.fen.split(' ')[1]))} ${L('played', 'ha giocato')} ${sn(n.san)}`);
    list.render(tree); show(n); Store.set('current', g);
    const p = position(), end = p.outcome();
    if (end) { finish(end); return true; }
    if (g.coach && (!bot || before.fen.split(' ')[1] === me)) comment(before, n);
    if (bot && turn() !== me) think();
    else orient();
    controls(); return true;
  }
  function position() { const p = new C.Position(g.start || C.START); for (const n of tree.path(head).slice(1)) p.make(p.parse(n.uci)); return p; }

  async function think() {
    const at = head, book = bot.elo >= 600 && head.ply < 3 + bot.elo / 170 ? Book.moves(head.fen) : [], t0 = performance.now();
    const left = g.base ? g.clocks[me === 'w' ? 1 : 0] : 1e9, pace = left < 60000 ? 0.25 : left < 180000 ? 0.5 : 1;
    let uci;
    try {
      if (book.length && Math.random() < 0.9) { const pool = book.flatMap(m => Array(Math.min(m.n, 8)).fill(m.uci)); uci = sample(pool); }
      else uci = await runner.run('play', g.start || C.START, tree.path(head).slice(1).map(n => n.uci), { ...bot, art: null, time: Math.min(bot.time || 900, left / 25) });
    } catch (e) { if (!dead && e.message !== 'cancelled') say('', L('The engine hit a problem: ', 'Il motore ha avuto un problema: ') + e.message); return; }
    const wait = (350 + Math.random() * 900) * pace - (performance.now() - t0);
    setTimeout(() => { if (!dead && !over && head === at) { if (view !== head) show(head); play(uci); } }, Math.max(0, wait));
  }
  async function comment(before, after) {
    try {
      const opts = { time: 550, lines: 2, depth: 17 };
      const a = Review.normalise(before, await coach.run('analyse', before.fen, [], opts)), b = Review.normalise(after, await coach.run('analyse', after.fen, [], opts));
      if (dead) return;
      const j = Review.move(before, after, a, b, 0), x = Coach.explain(before, after, a, b, j.cls, Book.classify(tree.path(after)));
      say('', `${CLASSES[j.cls].label}. ${x.text}`, j.cls);
      if (view === after) board.setBadge(after.uci.slice(2, 4), j.cls);
    } catch (e) { /* replaced by a newer move */ }
  }

  function finish(end) {
    if (over) return;
    over = end; clearInterval(timer); const box = mid.parentNode; if (box) box.classList.remove('coached'); runner.stop(); board.pre = null; Store.set('current', null); Sound.play('end');
    const p = Profile.get(), score = end.result === '1/2-1/2' ? .5 : (end.result === '1-0') === (me === 'w') ? 1 : 0, o = Book.classify(tree.path(head));
    const whiteBot = bot && me === 'b';
    const rec = { id: g.id, date: Date.now(), white: name('w'), black: name('b'), whiteElo: bot ? (whiteBot ? bot.elo : p.rating) : null, blackElo: bot ? (whiteBot ? p.rating : bot.elo) : null, result: end.result, reason: end.reason, start: g.start, moves: g.sans, source: g.mode, bot: g.bot, you: bot ? me : null, tc: g.tc, opening: o ? o.name : null };
    if (g.sans.length > 1) Games.save(rec);
    let change = '';
    if (bot && !g.helped && !g.start && g.sans.length > 1) {
      const r = Profile.elo(p.rating, bot.elo, score, p.games < 10 ? 48 : 24), d = r - p.rating;
      Profile.update({ rating: r, games: p.games + 1, history: [...p.history, [Date.now(), r]].slice(-400) });
      change = `${L('Rating', 'Punteggio')} ${r} (${d >= 0 ? '+' : '−'}${Math.abs(d)})`;
    }
    const title = end.result === '1/2-1/2' ? L('Draw', 'Patta') : bot ? (score ? L('You won', 'Hai vinto') : L(`${bot.name} won`, `Ha vinto ${bot.name}`)) : L((end.result === '1-0' ? 'White' : 'Black') + ' won', `Ha vinto il ${end.result === '1-0' ? 'Bianco' : 'Nero'}`);
    announce(title + L(' by ', ' per ') + tr(end.reason));
    show(head); tick();
    fill(note); fill(acts, navButtons(go).childNodes ? [...navButtons(go).childNodes] : null, iconButton('flip', 'Flip board', () => { board.flip(); layout(); }));
    side.prepend(h('div.result', h('h2', title), h('p', L('By ', 'Per ') + tr(end.reason) + '. ', change),
      g.sans.length > 1 ? h('a.btn.primary.wide', { href: '#/review/' + g.id + '?go' }, 'Review this game') : null,
      h('div.row', button('Rematch', () => again(true)), button('New opponent', () => again(false)))));
  }
  function again(same) {
    leave(); fill(root);
    if (!same) return swapCleanup(pagePlay(root, {}));
    const n = { ...g, id: newId(), you: me === 'w' ? 'b' : 'w', clocks: [g.base, g.base], sans: [], helped: g.coach || g.bar };
    Store.set('current', n); swapCleanup(playGame(root, n));
  }
  function controls() {
    const mine = !bot || turn() === me;
    fill(acts,
      iconButton('prev', 'Previous move', () => go('prev')), iconButton('next', 'Next move', () => go('next')),
      iconButton('undo', 'Take back', takeback), iconButton('hint', 'Hint', hint), iconButton('flip', 'Flip board', () => { board.flip(); layout(); }),
      iconButton('draw', bot ? 'Offer a draw' : 'Agree a draw', offerDraw), iconButton('flag', 'Resign', () => dialog('Resign this game?', h('p', 'It will be saved as a loss.'), [{ label: 'Keep playing' }, { label: 'Resign', main: true, run: () => finish({ result: (bot ? me : turn()) === 'w' ? '0-1' : '1-0', reason: 'resignation' }) }])));
    acts.children[2].disabled = !g.sans.length || (bot && !mine && g.sans.length < 2); acts.children[3].disabled = !mine;
  }
  function takeback() {
    runner.stop(); coach.stop(); g.helped = true;
    let n = bot ? (turn() === me ? 2 : 1) : 1;
    while (n-- && head.parent) { const p = head.parent; tree.remove(head); head = p; g.sans.pop(); }
    stamp = performance.now(); fill(note); list.render(tree); show(head); orient(); controls(); Store.set('current', g);
    if (bot && turn() !== me) think();
  }
  async function hint() {
    if (over || (bot && turn() !== me)) return;
    if (view !== head) show(head);
    g.helped = true; const at = head;
    if (!hintStep || hintStep.at !== at) { say('', 'Thinking…'); try { const r = await coach.run('analyse', head.fen, [], { time: 1300, lines: 1, depth: 20 }); hintStep = { at, uci: r.lines[0].pv[0], n: 0 }; } catch (e) { return; } }
    if (head !== at || dead || over) return;
    if (!hintStep.n++) { board.setMarks([[hintStep.uci.slice(0, 2), 'ring']]); say('', 'Look at the marked piece. Press the hint again to see where it goes.'); setTimeout(() => board.setMarks([]), 2500); }
    else { board.setArrows([{ uci: hintStep.uci, kind: 'best' }]); const p = new C.Position(at.fen); say('', L('Try ', 'Prova ') + sn(p.san(p.parse(hintStep.uci))) + '.'); }
  }
  async function offerDraw() {
    if (!bot) return void dialog(L('Agree to a draw?', 'Accettate la patta?'), h('p', L('Both players have to agree. The game ends here.', 'Dovete essere d’accordo entrambi. La partita finisce qui.')), [{ label: 'Keep playing' }, { label: L('Agree a draw', 'Patta'), main: true, run: () => finish({ result: '1/2-1/2', reason: 'agreement' }) }]);
    if (head.ply - drawAsked < 10) return say('bot', 'Ask me again in a few moves.');
    drawAsked = head.ply;
    if (head.ply < 40) return say('bot', 'Too early. Let us play a bit.');
    try {
      const r = await coach.run('analyse', head.fen, [], { time: 400, lines: 1 }), s = r.lines[0].cp * (turn() === me ? -1 : 1);
      if (!dead && !over) s < 40 ? finish({ result: '1/2-1/2', reason: 'agreement' }) : say('bot', 'No thanks, I like my position.');
    } catch (e) { /* cancelled */ }
  }
  const mid = h('div.stagehold');
  function layout() { const t = board.flipped ? 'w' : 'b', b = board.flipped ? 'b' : 'w'; fill(mid, stage(board, { top: strips[t], bottom: strips[b], bar: live ? bar : null })); if (live) bar.flip(board.flipped); }
  add(side, [note, list.el, typeMove(t => { if (over || (bot && turn() !== me)) return false; const p = new C.Position(head.fen), m = p.parse(t); return m ? play(C.uci(m)) : false; }),
    bot ? null : toggle('Turn the board after each move', Store.get('autoflip', false), v => { Store.set('autoflip', v); orient(); }), acts]);
  root.append(h('div.table' + (g.coach ? '.coached' : '') + (live ? '.barred' : ''), mid, side));
  layout(); list.render(tree); show(head); orient(); controls(); setKeys({ ...arrowKeys(go), f: () => { board.flip(); layout(); } });
  if (bot && !g.sans.length) say('bot', bot.line);
  stamp = performance.now();
  const already = position().outcome();
  if (already) finish(already);
  else { if (g.base) { tick(); timer = setInterval(tick, 100); } if (bot && turn() !== me) think(); }
  function leave() { dead = true; clearInterval(timer); if (!over) { if (head.ply) { settle(); const i = turn() === 'w' ? 0 : 1; if (g.base) g.clocks[i] -= g.inc; } Store.set('current', g); } runner.stop(); coach.stop(); if (live) live.stop(); }
  return leave;
}
