'use strict';
function pageLearn(root, params, kind, id) {
  if (kind === 'lesson') return lesson(root, LESSONS.find(l => l.id === id));
  if (kind === 'drill') return drill(root, DRILLS.find(d => d.id === id));
  if (kind === 'line') return trainLine(root, +id, params.side === 'b' ? 'b' : 'w');
  if (kind === 'vision') return vision(root);
  const p = Profile.get(), groups = [...new Set(LESSONS.map(l => l.group))];
  const tick = on => h('i.tick' + (on ? '.on' : ''), { svg: icon('check') });
  root.append(h('div.page', h('h1', 'Learn'),
    h('div.learn-cols',
      h('div', groups.map(g => h('section', h('h2', g), h('div.list', LESSONS.filter(l => l.group === g).map(l => h('a', { href: '#/learn/lesson/' + l.id }, tick(p.lessons[l.id]), l.title, h('span.mute', plural(l.steps.length, 'step')))))))),
      h('div',
        h('section', h('h2', 'Endgame drills'), h('p.mute', 'Play them out against the full engine.'), h('div.list', DRILLS.map(d => h('a', { href: '#/learn/drill/' + d.id }, tick(p.drills[d.id]), d.title, h('span.mute', d.goal === 'win' ? 'Win it' : 'Hold the draw'))))),
        h('section', h('h2', 'Board vision'), h('p', 'Find squares against the clock until coordinates are second nature.'), h('a.btn', { href: '#/learn/vision' }, L(`Start. Best score ${p.vision}`, `Inizia. Record: ${p.vision}`))),
        h('section', h('h2', 'Opening lines'), h('p', 'Pick any opening and practise it from memory.'), h('a.btn', { href: '#/openings' }, 'Choose an opening'))))));
}

function lesson(root, les) {
  if (!les) return pageLearn(root, {});
  let i = 0, todo, pos, token;
  const text = h('div.pad'), acts = h('div.row.pad'), says = h('div.says', { 'aria-live': 'polite' }), dots = h('div.steps');
  const board = new Board({ onMove: answer });
  function load() {
    token = {}; const s = les.steps[i]; pos = new C.Position(s.fen); todo = s.play ? [{ play: s.play, text: s.text }, ...(s.then || [])] : [];
    board.marks = []; board.flip(pos.turn === 1); board.movable = todo.length ? (pos.turn ? 'b' : 'w') : null; board.set(s.fen, { instant: true });
    fill(dots, les.steps.map((_, k) => h('i' + (k < i ? '.done' : k === i ? '.on' : ''))));
    fill(text, h('h1', les.title), h('p.big', s.text)); fill(says); buttons(!s.play);
  }
  const buttons = ok => fill(acts, ok ? button(i < les.steps.length - 1 ? 'Next' : 'Finish lesson', next, 'primary') : [button('Hint', () => { if (!board.movable) return; board.setMarks([[C.uci(pos.parse(todo[0].play[0])).slice(0, 2), 'ring']]); const k = les.steps[i].hint; if (k) fill(says, h('p', k)); setTimeout(() => board.setMarks([]), 2500); }), button('Show me', () => board.movable && answer(C.uci(pos.parse(todo[0].play[0]))))]);
  function answer(u) {
    const m = pos.parse(u), san = pos.san(m), t = token;
    if (!todo[0].play.includes(san)) {
      Sound.play('bad'); fill(says, h('span.big-ci', { svg: classIcon('inaccuracy') }), h('p', L(`${san} is legal, but not what we are after. Try again.`, `${sn(san)} è legale, ma non è la mossa che cerchiamo. Riprova.`)));
      return board.set(pos.fen());
    }
    board.marks = []; pos.make(m); Sound.forMove(san); board.set(pos.fen(), { last: u, instant: board.instantNext }); board.instantNext = false; board.setBadge(u.slice(2, 4), 'best'); todo.shift();
    if (!todo.length) { board.movable = null; Sound.play('good'); fill(says, h('span.big-ci', { svg: classIcon('best') }), h('p', 'That is it.')); return buttons(true); }
    const mov = board.movable; board.movable = null; fill(says);
    setTimeout(() => { if (t !== token) return; const r = pos.parse(todo[0].reply), ru = C.uci(r), rs = pos.san(r); pos.make(r); Sound.forMove(rs); board.movable = mov; board.set(pos.fen(), { last: ru }); fill(text, h('h1', les.title), h('p.big', todo[0].text)); }, 550);
  }
  function next() {
    if (++i < les.steps.length) return load();
    const p = Profile.get(); Profile.update({ lessons: { ...p.lessons, [les.id]: 1 } });
    const n = LESSONS[LESSONS.indexOf(les) + 1];
    fill(text, h('h1', 'Lesson complete'), h('p.big', les.title)); fill(says); fill(dots, les.steps.map(() => h('i.done'))); fill(acts, n ? h('a.btn.primary', { href: '#/learn/lesson/' + n.id }, L('Next: ', 'Avanti: ') + n.title) : null, h('a.btn', { href: '#/learn' }, 'All lessons'));
  }
  root.append(h('div.table', h('div.stagehold', stage(board)), h('aside.panel.side', dots, text, says, acts))); load();
  return () => { token = null; };
}

function drill(root, d) {
  if (!d) return pageLearn(root, {});
  const runner = new Engine.Runner(), says = h('div.says', { 'aria-live': 'polite' }), acts = h('div.row.pad'); let pos, moves, over, dead = false, count, token;
  const board = new Board({ flipped: d.you === 'b', onMove: play });
  const start = () => { runner.stop(); token = {}; pos = new C.Position(d.fen); moves = []; over = false; count = 0; board.movable = d.you; board.set(d.fen); fill(says, h('p', d.tip)); fill(acts, button('Start again', start), button('Hint', hint)); };
  async function hint() { if (over || (pos.turn ? 'b' : 'w') !== d.you) return; const t = token, n = moves.length; fill(says, h('p', 'Thinking…')); try { const r = await runner.run('analyse', d.fen, moves, { time: 900, lines: 1 }); if (dead || t !== token || n !== moves.length) return; board.setArrows([{ uci: r.lines[0].pv[0], kind: 'best' }]); fill(says, h('p', L('Follow the arrow.', 'Segui la freccia.'))); } catch (e) { /* cancelled */ } }
  function step(u) { const m = pos.parse(u), san = pos.san(m); pos.make(m); moves.push(u); Sound.forMove(san); board.set(pos.fen(), { last: u, instant: board.instantNext }); board.instantNext = false; return ended(); }
  function ended() {
    const o = pos.outcome(), held = d.goal === 'draw' && count >= 30;
    if (!o && !held) return false;
    over = true; board.movable = null;
    const ok = held || (d.goal === 'win' ? o.result === (d.you === 'w' ? '1-0' : '0-1') : o.result === '1/2-1/2');
    if (ok) { const p = Profile.get(); Profile.update({ drills: { ...p.drills, [d.id]: 1 } }); } Sound.play(ok ? 'good' : 'bad');
    const n = DRILLS[DRILLS.indexOf(d) + 1];
    fill(says, h('span.big-ci', { svg: classIcon(ok ? 'best' : 'mistake') }), h('p', ok ? (held ? 'You held for thirty moves. That is a draw.' : L(`Done in ${plural(count, 'move')}, by ${o.reason}.`, `Fatto in ${plural(count, 'move')}, per ${tr(o.reason)}.`)) : L(`It ended by ${o.reason}. Have another go.`, `È finita per ${tr(o.reason)}. Riprovaci.`)));
    fill(acts, button(ok ? 'Again' : 'Try again', start, ok ? null : 'primary'), ok && n ? h('a.btn.primary', { href: '#/learn/drill/' + n.id }, L('Next: ', 'Avanti: ') + n.title) : null, h('a.btn', { href: '#/learn' }, 'All drills'));
    return true;
  }
  async function play(u) { const t = token; count++; fill(says, h('p', d.tip)); if (step(u)) return; try { const r = await runner.run('analyse', d.fen, moves, { time: 600, lines: 1 }); setTimeout(() => !dead && t === token && !over && step(r.lines[0].pv[0]), 200); } catch (e) { if (!dead && t === token) fill(says, h('p', L('The engine hit a problem: ', 'Il motore ha avuto un problema: ') + e.message)); } }
  root.append(h('div.table', h('div.stagehold', stage(board)), h('aside.panel.side', h('div.pad', h('h1', d.title), h('p.big', d.goal === 'win' ? 'Checkmate the engine.' : 'Hold the draw against the engine.')), says, acts))); start();
  return () => { dead = true; runner.stop(); };
}

function trainLine(root, idx, side) {
  const o = OPENING_LINES[idx]; if (!o) return pageLearn(root, {});
  let i, pos, slips, token; const says = h('div.says', { 'aria-live': 'polite' }), acts = h('div.row.pad'), trail = h('div.line.pad');
  const board = new Board({ flipped: side === 'b', onMove: answer });
  const mine = () => (pos.turn ? 'b' : 'w') === side;
  function start() { i = 0; slips = 0; token = {}; pos = new C.Position(); trail.textContent = ''; board.movable = side; board.set(C.START); fill(says, h('p', 'Play the line from memory.')); fill(acts, button('Show move', () => { if (!mine()) return; slips++; board.setArrows([{ uci: C.uci(pos.parse(o.moves[i])), kind: 'best' }]); }), h('a.btn', { href: `#/learn/line/${idx}?side=${side === 'w' ? 'b' : 'w'}` }, L(`Play ${side === 'w' ? 'Black' : 'White'}`, `Gioca col ${side === 'w' ? 'Nero' : 'Bianco'}`))); auto(); }
  function step() { const m = pos.parse(o.moves[i++]), u = C.uci(m), san = pos.san(m); pos.make(m); Sound.forMove(san); board.set(pos.fen(), { last: u, instant: board.instantNext }); board.instantNext = false; trail.textContent = Coach.sans(C.START, o.moves.slice(0, i), 40); if (i >= o.moves.length) done(); else auto(); }
  function auto() { const t = token; if (i < o.moves.length && !mine()) setTimeout(() => t === token && step(), 450); }
  function answer(u) { if (C.uci(pos.parse(o.moves[i])) === u) { fill(says, h('p', 'Right.')); return step(); } slips++; Sound.play('bad'); board.set(pos.fen()); fill(says, h('p', 'The book plays something else here.')); }
  function done() {
    board.movable = null; if (!slips) { const p = Profile.get(); Profile.update({ lines: { ...p.lines, [idx + side]: 1 } }); Sound.play('good'); }
    fill(says, h('span.big-ci', { svg: classIcon(slips ? 'good' : 'best') }), h('p', slips ? L(`Finished with ${plural(slips, 'slip')}. Repeat it until it is clean.`, `Finita con ${plural(slips, 'slip')}. Ripetila finché non viene pulita.`) : 'The whole line from memory.'));
    fill(acts, button('Again', start, 'primary'), h('a.btn', { href: '#/play?fen=' + encodeURIComponent(pos.fen()) }, 'Play on from here'), h('a.btn', { href: '#/openings' }, 'Openings'));
  }
  root.append(h('div.table', h('div.stagehold', stage(board)), h('aside.panel.side', h('div.pad', h('p.mute', o.eco), h('h1', opName(o.name))), says, trail, acts))); start();
  return () => { token = null; };
}

function vision(root) {
  let target, score = 0, t0 = 0, timer, flipped = false; const big = h('p.target'), info = h('div.pad'), acts = h('div.row.pad'), board = new Board({ onSquare: hit }); board.set('4k3/8/8/8/8/8/8/4K3 w - - 0 1'); board.layer.remove(); board.coords.remove();
  const pick = () => { let t; do t = 'abcdefgh'[Math.random() * 8 | 0] + (1 + (Math.random() * 8 | 0)); while (t === target); target = t; big.textContent = t; announce(t); };
  function hit(s) { if (!timer) return false; if (s === target) { score++; Sound.play('move'); board.setMarks([[s, 'right']]); pick(); } else { Sound.play('bad'); board.setMarks([[s, 'wrong']]); } return false; }
  const draw = () => { const left = 30000 - (performance.now() - t0); fill(info, h('h1', 'Board vision'), h('p.bignum', score), h('p.mute', L(fmtClock(left) + ' left', 'Restano ' + fmtClock(left)))); if (left <= 0) end(); };
  function start() { score = 0; t0 = performance.now(); clearInterval(timer); timer = setInterval(draw, 200); pick(); draw(); fill(acts); }
  function end() { clearInterval(timer); timer = null; const p = Profile.get(), best = Math.max(p.vision, score); Profile.update({ vision: best }); big.textContent = ''; Sound.play('end'); fill(info, h('h1', L('Time', 'Tempo scaduto')), h('p.bignum', score), h('p.mute', L('Best: ', 'Record: ') + best)); ready('Go again'); }
  const ready = l => fill(acts, button(l, start, 'primary'), button(flipped ? L('Side: Black', 'Lato: Nero') : L('Side: White', 'Lato: Bianco'), () => { flipped = !flipped; board.flip(flipped); ready(l); }), h('a.btn', { href: '#/learn' }, 'Back'));
  fill(info, h('h1', 'Board vision'), h('p.big', 'A square’s name appears. Click it. You have 30 seconds.')); ready('Start');
  root.append(h('div.table', h('div.stagehold', stage(board)), h('aside.panel.side', info, big, acts)));
  return () => clearInterval(timer);
}
