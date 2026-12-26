'use strict';
/* ---------- game review ---------- */
function pageReview(root, params, id) {
  const g = Games.find(id);
  if (!g) return void root.append(h('div.empty', h('h1', 'Game not found'), h('p', 'It may have been deleted, or saved in another browser.'), h('a.btn.primary', { href: '#/games' }, 'All games')));
  const tree = gameTree(g), nodes = tree.main(), first = nodes[0].fen.split(' ')[1] === 'b' ? 1 : 0;
  let view = nodes[0], rv = g.review, job = null, graph, tab = 'summary', retry = null, dead = false, auto = null, demo = null, quips = [];
  const guide = new Guide(), table = h('div.table.recap');
  // On phones this switches section from beside the bird, so the tabs need no scrolling to.
  const section = h('select.section', { 'aria-label': L('Section', 'Sezione'), onchange: e => setTab(e.target.value) }, [['summary', 'Summary'], ['moves', 'Moves'], ['retry', L('Mistakes', 'Errori')]].map(([v, l]) => h('option', { value: v }, l)));
  guide.slot.append(section);
  guide.onchange = () => { script(); tab === 'summary' ? greet() : tab === 'moves' ? card() : retry && retry.again(); };
  const bar = new EvalBar(), side = h('aside.panel.side', { 'aria-label': 'Review' }), mid = h('div.stagehold');
  const board = new Board({ flipped: g.you === 'b', movable: 'both', onMove: tryMove });
  const live = new LiveAnalysis(r => { if (view.fen !== r.fen || mainIndex(view) >= 0) return; const l = r.lines[0];
    if (!l) { const o = board.pos.outcome(); if (o) { bar.set({ over: o.result, cp: o.result === '1-0' ? 1 : o.result === '0-1' ? -1 : 0 }, board.flipped); if (offline) fill(offline, L('Game over by ', 'Partita finita per ') + tr(o.reason) + '.'); } return; } bar.set(l, board.flipped); if (offline) fill(offline, h('b', fmtEval(l)), ' ', Coach.sans(r.fen, l.pv, 6)); });
  let offline = null;
  const mainIndex = n => nodes.indexOf(n);
  // On a phone, bring the comment and the board back into view.
  const top = () => { if (innerWidth <= 760 && scrollY) scrollTo(0, 0); };
  const list = new MoveList({ onpick: n => { show(n); top(); }, cls: n => { const i = mainIndex(n); return rv && i > 0 ? rv.cls[i] : null; } });
  const strips = { w: h('div.strip'), b: h('div.strip') };
  const strip = c => fill(strips[c], h('span.avatar.you', { class: 'side-' + c }, tr(c === 'w' ? g.white : g.black)[0]), h('div', h('strong', tr(c === 'w' ? g.white : g.black), ' ', h('small', (c === 'w' ? g.whiteElo : g.blackElo) || '')), captured(view.fen, c)), rv && rv.acc[c] != null ? h('b.accbox', { title: 'Accuracy' }, nf(rv.acc[c])) : null);

  function layout() { const t = board.flipped ? 'w' : 'b', b = board.flipped ? 'b' : 'w'; fill(mid, stage(board, { top: strips[t], bottom: strips[b], bar, under: navButtons(go, iconButton('flip', 'Flip board', flip)) })); }
  function flip() { board.flip(); layout(); if (retry) bar.flip(board.flipped); else show(view); }
  const go = to => { if (retry) return retry.step(to); const n = to === 'last' ? nodes[nodes.length - 1] : stepNode(view, to); if (n !== view) { if (to === 'next') Sound.forMove(n.san); show(n); top(); } };

  // how: 'auto' while the bird plays the game by itself, 'demo' while it shows a better line
  function show(n, how) {
    if (how !== 'auto') halt(); if (how !== 'demo') demo = null;
    view = n; retry = null; draw(n);
    if (rv) { if (n.parent && tab === 'summary') setTab('moves'); else if (tab === 'moves') card(); }
  }
  function draw(n) {
    const i = mainIndex(n);
    board.movable = 'both'; board.set(n.fen, { last: n.uci || null, instant: board.instantNext }); board.instantNext = false;
    strip('w'); strip('b'); list.select(n);
    if (rv && i >= 0) {
      live.stop(); bar.set(rv.evals[i], board.flipped); if (graph) graph.at(i);
      if (i > 0) {
        const c = rv.cls[i], b = rv.evals[i - 1].pv[0];
        board.setBadge(n.uci.slice(2, 4), c);
        if (b && b !== n.uci && c !== 'book' && c !== 'forced') board.setArrows([{ uci: b, kind: 'best' }]);
      }
    } else if (rv) live.look(n.fen, 1);
  }
  function tryMove(uci) {
    if (retry) return retry.answer(uci);
    const n = tree.add(view, uci); if (!n) return;
    Sound.forMove(n.san); if (mainIndex(n) < 0) list.render(tree); show(n);
  }

  /* --- running the engine --- */
  function begin(level) {
    table.classList.remove('tour'); table.classList.add('recap');
    const pct = h('i'), label = h('p', 'Starting the engine…');
    fill(side, h('div.working', h('h2', 'Reviewing your game'), h('div.progress', { role: 'progressbar', 'aria-label': 'Review progress' }, pct), label, button('Cancel', () => { job.cancel(); giveUp(); })));
    job = Review.start(nodes, level, (p, again) => { pct.style.transform = `scaleX(${again ? .75 + p / 4 : p * (level === 'quick' ? 1 : .75)})`; label.textContent = again ? L('Taking a closer look at the key moments…', 'Riguardo più a fondo i momenti decisivi…') : L(`${Math.round(p * (nodes.length - 1))} of ${plural(nodes.length - 1, 'position')} checked`, `${Math.round(p * (nodes.length - 1))} di ${plural(nodes.length - 1, 'position')} controllate`); });
    job.done.then(r => { if (dead) return; rv = r; rv.level = level; rv.engine = Engine.name; g.review = rv; Games.save(g); Sound.play('good'); ready(); }, e => { if (!dead && e.message !== 'cancelled') { giveUp(); toast(L('Review failed: ', 'Analisi non riuscita: ') + e.message); } });
  }
  // Back to the review there was before, if any.
  const giveUp = () => { if (g.review) { rv = g.review; ready(); } else intro(); };
  function intro() {
    let level = Settings.depth;
    fill(side, h('div.pad', h('h1', 'Review this game'), h('p', L(`The engine checks all ${plural(nodes.length - 1, 'move')}, grades each one and explains what went wrong.`, `Il motore controlla la partita (${plural(nodes.length - 1, 'move')}), valuta ogni mossa e spiega cosa è andato storto.`)),
      segmented([['quick', 'Quick'], ['standard', 'Standard'], ['deep', 'Deep']], level, v => level = v, 'Depth'),
      h('p.mute', 'Deep takes about three times as long as standard and catches more.'), button('Start review', () => begin(level), 'primary.wide')), list.el);
    list.render(tree); list.select(view);
  }

  /* --- results --- */
  const body = h('div.tabbody'), tabs = h('div.tabs', { role: 'tablist' });
  function ready() { rv.sans = nodes.map(n => n.san); script(); fill(side, tabs, body); layout(); setTab('summary'); show(nodes[0]); }
  const sideOf = i => (i - 1 + first) & 1 ? 'b' : 'w', bads = i => i && (!g.you || sideOf(i) === g.you) && BAD.includes(rv.cls[i]) && rv.evals[i - 1].pv.length;
  const script = () => { quips = guide.script(rv.cls, sideOf, g.you); };
  function setTab(t) {
    board.setMarks([]);
    if (t !== 'moves') { halt(); demo = null; } if (tab !== t) top();
    if (retry && t !== 'retry') draw(view);   // the exercise may have left a move on the board
    tab = t; retry = null; table.classList.toggle('tour', t !== 'summary'); table.classList.toggle('recap', t === 'summary'); section.value = t;
    fill(tabs, [['summary', 'Summary'], ['moves', 'Moves'], ['retry', 'Retry mistakes']].map(([k, l]) => h('button', { role: 'tab', 'aria-selected': String(k === t), onclick: () => { setTab(k); } }, l)));
    if (t === 'summary') summary(); else if (t === 'moves') { graph = evalGraph(rv, i => show(nodes[i])); graph.at(Math.max(0, mainIndex(view))); fill(body, guide.el, h('div.pad', graph.el), list.el); list.render(tree); list.select(view); card(); }
    else retryTab();
  }
  // The main-line move that "Next" leads to, also from inside a side line.
  function stepOn() { let i = demo ? demo.i : -1, n = view; if (i < 0) { while (mainIndex(n) < 0) n = n.parent; i = mainIndex(n); } return nodes[i + 1]; }
  const forward = () => { const n = stepOn(); if (n) { Sound.forMove(n.san); show(n); top(); } };
  // The comment before this one: from a side line or a shown line, that is the move of the game it started from.
  function stepBack() { if (demo) return nodes[demo.i]; let n = view; while (mainIndex(n) < 0) n = n.parent; return n === view ? nodes[mainIndex(n) - 1] : n; }
  function back() { const n = stepBack(); if (n) { show(n); top(); } }
  function controls() {
    const prev = iconButton('prev', L('Previous comment', 'Commento precedente'), back); prev.classList.add('back'); prev.disabled = !stepBack();
    return stepOn() ? [iconButton(auto ? 'pause' : 'run', auto ? L('Pause', 'Pausa') : L('Play the game with comments', 'Riproduci la partita con i commenti'), () => auto ? (halt(), guide.acts.replaceChildren(...controls())) : play()), prev, button('Next', forward, 'primary')]
      : [prev, nodes.some((_, i) => bads(i)) ? button('Retry mistakes', () => setTab('retry'), 'primary') : button('Summary', () => setTab('summary'), 'primary')];
  }
  function halt() { if (auto) { clearTimeout(auto); auto = null; } }
  // Plays on by itself, waiting long enough to read each remark.
  function play() {
    halt(); top();
    const next = () => { const n = stepOn(); if (dead || !n || document.hidden) { auto = null; return card(); } Sound.forMove(n.san); auto = -1; show(n, 'auto'); wait(); };
    const wait = () => { if (stepOn()) auto = setTimeout(next, rv.cls[mainIndex(view)] === 'book' ? 1900 : clamp(1100 + guide.bubble.textContent.length * 42, 1800, 8000)); else { auto = null; card(); } };
    if (mainIndex(view) > 0 || demo) { auto = -1; next(); } else { auto = setTimeout(next, 900); card(); }
  }
  function card() {
    const i = mainIndex(view), acts = controls(); offline = null;
    if (demo) {
      const moves = Coach.sans(demo.from.fen, demo.pv, demo.k).replace(/(\d\.+) /g, '$1\u00a0').split(' '), last = moves.pop();
      return guide.say({ icon: 'best', title: L(`${demo.san} was better`, `Era meglio ${sn(demo.san)}`), text: [moves.join(' ') + ' ', h('b', last), ' ', demo.k >= demo.pv.length ? h('button.link', { onclick: () => show(nodes[demo.i]) }, 'Back to the game') : null], more: demo.why ? demo.why[0].toUpperCase() + demo.why.slice(1) : null, acts });
    }
    if (i === 0) return guide.say({ title: guide.hello, text: L('Press Next, or the play button and I will do the talking. Try your own ideas on the board whenever you like.', 'Premi Avanti, oppure il tasto play e commento io mossa per mossa. Quando vuoi, prova le tue idee sulla scacchiera.'), acts });
    if (i < 0) { offline = h('span', 'Thinking…'); return guide.say({ title: L('Your idea: ', 'La tua idea: ') + sn(view.san), text: [offline, ' ', h('button.link', { onclick: () => { let n = view; while (mainIndex(n) < 0) n = n.parent; show(n); } }, 'Back to the game')], acts }); }
    const c = rv.cls[i], x = Coach.explain(nodes[i - 1], view, rv.evals[i - 1], rv.evals[i], c, Book.classify(nodes.slice(0, i + 1)));
    const mate = /#$/.test(view.san), foe = g.you && sideOf(i) !== g.you, bad = BAD.includes(c);
    const same = c === 'best' && quips[i] && /engine would play|motore giocherebbe/.test(x.text);
    guide.say({
      icon: c, score: fmtEval(rv.evals[i]), acts, title: mate ? L(`${view.san} is checkmate!`, `${sn(view.san)} è scacco matto!`) : `${sn(view.san)} ${HEADLINES[c]}`,
      text: mate ? L('And that is the game.', 'E la partita finisce qui.') : [quips[i] && quips[i].length + x.text.length < 145 ? quips[i] : '', same ? '' : x.problem].filter(Boolean).join(' '),
      more: x.why ? [h('b', bad ? L(`${x.best.san} was better`, `Era meglio ${x.best.san}`) : L(`${x.best.san} was more precise`, `Più precisa ${x.best.san}`)), ': ' + x.why + ' ', h('button.link', { onclick: () => showBest(i, x.why) }, 'Show me')] : null,
      mood: mate && foe ? 'sad' : mate || c === 'brilliant' || c === 'great' ? 'wow' : bad ? (foe ? 'happy' : 'sad') : c === 'best' || c === 'strong' ? 'happy' : 'calm',
    });
  }
  function showBest(i, why) {
    const from = nodes[i - 1], pv = rv.evals[i - 1].pv.slice(0, 6), p = new C.Position(from.fen), mine = demo = { i, from, pv, why, k: 0, san: p.san(p.parse(pv[0])) };
    let n = from; halt(); top(); board.set(from.fen, { last: from.uci || null });
    const next = () => {
      if (dead || demo !== mine || mine.k >= pv.length) return;
      const m = tree.add(n, pv[mine.k]); if (!m) return; mine.k++; n = m;
      list.render(tree); Sound.forMove(n.san); show(n, 'demo'); setTimeout(next, 1000);
    };
    setTimeout(next, 450);
  }
  function summary() {
    graph = evalGraph(rv, i => show(nodes[i]));
    const a = Review.counts(rv, 0, first), b = Review.counts(rv, 1, first), pw = Review.performance(rv, 0, first), pb = Review.performance(rv, 1, first), o = Book.classify(nodes);
    const ph = Review.phases(nodes), phaseAcc = (k, s) => { const v = rv.moveAcc.filter((_, i) => i && ph[i - 1] === k && ((i - 1 + first) & 1) === s); return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : '–'; };
    const jump = (k, s) => { const from = mainIndex(view), hit = [...nodes.keys()].filter(i => i && rv.cls[i] === k && ((i - 1 + first) & 1) === s); if (hit.length) show(nodes[hit.find(i => i > from) || hit[0]]); };
    const keys = Review.keyMoments(rv);
    fill(body, guide.el, h('div.pad',
      graph.el,
      h('table.tally', h('thead', h('tr', h('th', o ? opName(o.name) : ''), h('th', tr(g.white)), h('th', tr(g.black)))),
        h('tbody', h('tr.top', h('th', 'Accuracy'), h('td', h('b.accbox', nf(rv.acc.w) ?? '–')), h('td', h('b.accbox', nf(rv.acc.b) ?? '–'))),
          Object.keys(CLASSES).filter(k => a[k] || b[k] || ['brilliant', 'blunder'].includes(k)).map(k => h('tr', { title: CLASSES[k].note }, h('th', h('span', { svg: classIcon(k) }), CLASSES[k].label), ...[a[k], b[k]].map((v, s) => h('td', v ? h('button.link', { onclick: () => jump(k, s), 'aria-label': L(`Show ${CLASSES[k].label} moves`, `Mostra le mosse: ${CLASSES[k].label}`) }, v) : h('span.mute', 0))))),
          ['Opening', 'Middlegame', 'Endgame'].map((n, k) => h('tr.phase', h('th', L(n + ' accuracy', 'Precisione, ' + tr(n).toLowerCase())), h('td', phaseAcc(k, 0)), h('td', phaseAcc(k, 1)))),
          pw || pb ? h('tr.phase', { title: 'Estimated from this game alone, so treat it as a rough guide' }, h('th', 'Played like, roughly'), h('td', pw || '–'), h('td', pb || '–')) : null)),
      keys.length ? h('h3', 'Turning points') : null,
      h('div.keys', keys.map(k => h('button', { onclick: () => show(nodes[k.i]) }, h('span', { svg: classIcon(k.c) }), h('b', Math.ceil((k.i + first) / 2) + ((k.i - 1 + first) & 1 ? '… ' : '. ') + sn(nodes[k.i].san)), h('span.mute', `${fmtEval(rv.evals[k.i - 1])} → ${fmtEval(rv.evals[k.i])}`)))),
      rv.engine ? h('p.mute', L(`Checked by ${rv.engine}.`, `Analisi di ${tr(rv.engine)}.`)) : null,
      h('div.row', h('a.btn', { href: '#/analysis?game=' + g.id }, 'Open in analysis'), button('Copy PGN', () => copy(gameTree(g).pgn(), 'PGN')), button('Review again, deeper', () => { rv = null; graph = null; begin('deep'); }))));
    graph.at(Math.max(0, mainIndex(view))); greet();
  }
  const greet = () => guide.say({ title: guide.hello, text: verdict(), mood: 'happy', acts: [button(L('Go through it', 'Guardiamola'), () => { setTab('moves'); if (nodes.indexOf(view) < 0 || !stepOn()) show(nodes[0]); play(); }, 'primary')] });
  function verdict() {
    const big = rv.loss.reduce((m, l, i) => l > rv.loss[m] ? i : m, 0), who = i => ((i - 1 + first) & 1 ? tr(g.black) : tr(g.white));
    const swing = rv.loss[big], lead = g.result === '1/2-1/2' ? L('The game was drawn', 'La partita è finita patta') : g.result === '1-0' ? L(`${g.white} won`, `Ha vinto ${tr(g.white)}`) : g.result === '0-1' ? L(`${g.black} won`, `Ha vinto ${tr(g.black)}`) : L('The game was left unfinished', 'La partita non è stata conclusa');
    if (swing < 10) return lead + L('. Neither side made a serious error.', '. Nessuno dei due ha commesso errori gravi.');
    const at = Math.ceil((big + first) / 2);
    return `${lead}. ` + L(`The biggest swing was ${who(big)}’s ${nodes[big].san} on move ${at}, which gave away ${Math.round(swing)} points of winning chances.`, `La svolta è stata ${sn(nodes[big].san)} di ${who(big)} alla mossa ${at}: è costata ${Math.round(swing)} punti di probabilità di vittoria.`);
  }

  /* --- retry your mistakes --- */
  // `redo` remembers the place and how each one went: 'ok' solved, 'no' answer shown.
  const checker = new Engine.Runner(), redo = { list: null, k: 0, marks: {} };
  function retryTab() {
    const all = [...nodes.keys()].filter(bads), cap = t => t && t[0].toUpperCase() + t.slice(1);
    if (!redo.list || redo.list.some(i => !all.includes(i))) { redo.list = all; redo.k = 0; redo.marks = {}; }
    const index = h('div.keys'); graph = null; live.stop(); fill(body, guide.el, h('div.pad', index));
    const number = i => Math.ceil((i + first) / 2) + ((i - 1 + first) & 1 ? '… ' : '. ') + sn(nodes[i].san), left = () => redo.list.filter(i => redo.marks[i] !== 'ok');
    const marks = () => {
      const { list, k } = redo;
      fill(index, list.map((i, n) => h('button', { 'aria-current': n === k ? 'true' : null, onclick: () => { open(n); top(); } }, h('span', { svg: classIcon(rv.cls[i]) }), h('b', number(i)), h('span.mute', redo.marks[i] === 'ok' ? L('Solved', 'Risolto') : redo.marks[i] ? L('Answer seen', 'Risposta vista') : ''))));
      return h('div.steps', { 'aria-hidden': 'true' }, list.map((i, n) => h('i' + (n === k ? '.on' : redo.marks[i] === 'ok' ? '.done' : redo.marks[i] ? '.seen' : ''))));
    };
    const back = () => { const b = iconButton('prev', L('Previous mistake', 'Errore precedente'), () => open(redo.k - 1)); b.classList.add('back'); b.disabled = !redo.k; return b; };

    function finish() {
      const list = redo.list, open2 = left(), ok = list.length - open2.length; redo.k = list.length; board.movable = null; board.setMarks([]); board.setArrows([]);
      const say = () => guide.say({ title: list.length ? L('All done', 'Finito') : L('Nothing to fix', 'Niente da correggere'), track: marks(), mood: open2.length ? 'calm' : 'wow',
        text: !list.length ? 'There are no inaccuracies or mistakes to retry here.' : L(`You solved ${ok} of ${list.length} yourself.`, `Ne hai risolti ${ok} su ${list.length} da solo.`),
        more: open2.length ? h('span.pills', button(L('Retry the others', 'Riprova gli altri'), () => { redo.list = open2; redo.marks = {}; open(0); })) : null,
        acts: [list.length ? back() : null, button('Summary', () => setTab('summary'), 'primary')].filter(Boolean) });
      retry = { answer() {}, again: say, step: to => { if (list.length && to !== 'next') open(to === 'first' ? 0 : list.length - 1); } }; say();
    }

    function open(k) {
      const list = redo.list; if (k >= list.length) return finish(); if (k < 0) return;
      redo.k = k; checker.stop();
      const i = list[k], at = nodes[i - 1], e = rv.evals[i - 1], black = at.fen.split(' ')[1] === 'b', x = Coach.explain(at, nodes[i], e, rv.evals[i], rv.cls[i]), token = {}, best = x.best ? x.best.san : '';
      let hints = 0, over = false, last;
      view = at; bar.set(null);
      if (board.flipped !== black) { board.flip(black); layout(); }
      const reset = () => { board.marks = []; board.movable = black ? 'b' : 'w'; board.set(at.fen, { last: at.uci || null }); };
      const say = o => { last = o; guide.say({ track: marks(), acts: [back(), button(k < list.length - 1 ? 'Next' : L('Finish', 'Fine'), () => open(k + 1), 'primary')], ...o }); };
      const pills = () => h('span.pills', button('Hint', hint), button('Show the answer', reveal));
      const seeIt = () => h('button.link', { onclick: () => { setTab('moves'); show(nodes[i]); showBest(i, x.why); } }, 'Show me');
      const here = () => retry && retry.token === token && !dead;
      function hint() {
        if (over) return; reset();
        if (!hints++) { board.setMarks([[e.pv[0].slice(0, 2), 'ring']]); setTimeout(() => here() && board.setMarks([]), 2500); say({ ...last, text: 'Look at the marked piece. Press the hint again to see where it goes.' }); }
        else reveal();
      }
      function reveal() {
        over = true; redo.marks[i] = redo.marks[i] || 'no'; reset(); board.movable = null; board.setArrows([{ uci: e.pv[0], kind: 'best' }]); bar.set(e, board.flipped);
        say({ icon: 'best', title: L(`${best} was the move`, `La mossa era ${best}`), text: [cap(x.why), ' ', seeIt()] });
      }
      async function answer(uci) {
        if (over) return;
        const p = new C.Position(at.fen), m = p.parse(uci), san = p.san(m); p.make(m); const node = { fen: p.fen(), san, uci, parent: at };
        board.movable = null; board.set(node.fen, { last: uci, instant: board.instantNext }); board.instantNext = false; Sound.forMove(san);
        let good = uci === e.pv[0], note = '';
        if (!good) {
          say({ title: sn(san), text: L('Checking…', 'Controllo…') });
          try {
            const out = p.legal().length ? await checker.run('analyse', node.fen, [], { time: 900, lines: 1 }) : { over: p.inCheck() ? 'mate' : 'stalemate', lines: [] }, q = Review.normalise(node, out);
            good = (winPct(e.cp) - winPct(q.cp)) * (black ? -1 : 1) < 3.5;
            const cls = Review.move(at, node, e, q, 0).cls; if (!good) note = BAD.includes(cls) ? Coach.explain(at, node, e, q, cls).problem : L('Playable, but there is better.', 'Si può giocare, ma c’è di meglio.');
          } catch (err) { if (here() && err.message !== 'cancelled') { reset(); say({ title: sn(san), text: L('The engine hit a problem: ', 'Il motore ha avuto un problema: ') + err.message, more: pills() }); } return; }
          if (!here()) return;
        }
        board.setBadge(uci.slice(2, 4), good ? 'best' : 'mistake'); Sound.play(good ? 'good' : 'bad');
        if (good) {
          over = true; if (redo.marks[i] !== 'no') redo.marks[i] = 'ok'; bar.set(e, board.flipped);
          return say({ icon: 'best', mood: 'happy', title: L(`${san} is right!`, `${sn(san)} è giusta!`), text: [uci === e.pv[0] ? cap(x.why) : L(`Just as good. The engine’s pick was ${best}: `, `Va bene anche questa. Il motore sceglieva ${best}: `) + x.why, ' ', seeIt()] });
        }
        say({ icon: 'mistake', mood: 'sad', title: L(`${san} is not it`, `${sn(san)} non va bene`), text: note + L(' Try again.', ' Riprova.'), more: pills() });
        setTimeout(() => { if (here() && !over) reset(); }, 1100);
      }
      retry = { token, answer, again: () => say(last), step: to => open(to === 'prev' ? k - 1 : to === 'next' ? k + 1 : to === 'first' ? 0 : list.length - 1) };
      reset(); say({ icon: rv.cls[i], title: L(`Mistake ${k + 1} of ${list.length}`, `Errore ${k + 1} di ${list.length}`), text: L(`In the game: ${number(i)}. Find something better.`, `In partita: ${number(i)}. Trova di meglio.`), more: pills() });
    }
    open(redo.k);
  }

  table.append(mid, side); root.append(table); layout(); setKeys({ ...arrowKeys(go), f: flip });
  if (rv) ready(); else { show(nodes[0]); bar.set(null); 'go' in params ? begin(Settings.depth) : intro(); }
  return () => { dead = true; halt(); if (job) job.cancel(); live.stop(); checker.stop(); };
}

/* ---------- analysis board ---------- */
function pageAnalysis(root, params) {
  let tree = new GameTree(), view, dead = false, lines = Store.get('lines', 3), lastRes = null;
  const src = params.game && Games.find(params.game), saved = Store.get('analysis', null);
  try { tree = src ? gameTree(src) : params.fen ? new GameTree(new C.Position(params.fen).fen()) : saved ? parsePgn(saved, true) : tree; } catch (e) { /* start clean */ }
  const bar = new EvalBar(), engineBox = h('div.engine', { 'aria-live': 'off' }), name = h('p.opening'), book = h('div.bookmoves'), mid = h('div.stagehold'), side = h('aside.panel.side', { 'aria-label': 'Analysis' });
  const board = new Board({ movable: 'both', flipped: src ? src.you === 'b' : false, onMove: u => play(u) });
  const list = new MoveList({ onpick: n => show(n), empty: 'Move a piece, or load a game or position.' });
  const live = new LiveAnalysis(r => {
    if (dead || r.fen !== view.fen) return; lastRes = r;
    if (r.over || !r.lines.length) return;
    bar.set(r.lines[0], board.flipped);
    if (!board.sel || board.sel < 0) board.setArrows(r.lines.slice(0, lines).filter(l => l.pv[0] && Math.abs(winPct(l.cp) - winPct(r.lines[0].cp)) < 8).map((l, i) => ({ uci: l.pv[0], kind: i ? 'alt' : 'best' })).reverse());
    fill(engineBox, h('div.head', h('span.mute', `${tr(Engine.name)}, ${L('depth', 'profondità')} ${r.depth}`)), r.lines.map(l => h('button.pvline', { title: 'Play this move', onclick: () => play(l.pv[0]) }, h('b' + (l.cp >= 0 ? '.w' : '.b'), fmtEval(l)), h('span', Coach.sans(r.fen, l.pv, 10)))));
  });
  live.on = Store.get('engineOn', true);
  function play(u) { const n = tree.add(view, u); if (!n) return false; Sound.forMove(n.san); list.render(tree); show(n); keep(); return true; }
  const keep = () => { if (!src) Store.set('analysis', tree.main().length > 1 || tree.root.fen !== C.START ? tree.pgn() : null); };
  function show(n) {
    view = n; board.set(n.fen, { last: n.uci || null, instant: board.instantNext }); board.instantNext = false; list.select(n);
    const o = Book.classify(tree.path(n)); name.textContent = o ? `${o.eco} ${opName(o.name)}` : '';
    fill(book, Book.moves(n.fen).slice(0, 6).map(m => h('button', { onclick: () => play(m.uci) }, sn(m.san))));
    const over = board.pos.outcome();
    if (over && !board.pos.legal().length) { live.stop(); bar.set({ over: over.result, cp: over.result === '1-0' ? 1 : over.result === '0-1' ? -1 : 0 }, board.flipped); fill(engineBox, h('p', L('Game over by ', 'Partita finita per ') + tr(over.reason) + '.')); }
    else if (live.on) { fill(engineBox, h('p.mute', 'Thinking…')); live.look(n.fen, lines); } else { fill(engineBox, h('p.mute', 'Engine is off.')); bar.set(null); }
  }
  const go = to => { const n = stepNode(view, to); if (n !== view) { if (to === 'next') Sound.forMove(n.san); show(n); } };
  const reload = t => { tree = t; list.render(tree); show(tree.root); keep(); };
  function layout() { fill(mid, stage(board, { bar, under: navButtons(go, [iconButton('flip', 'Flip board', () => { board.flip(); show(view); }), iconButton('trash', 'Delete from this move on', () => { if (view.parent) { const p = tree.remove(view); list.render(tree); show(p); keep(); } else toast(L('Go to a move first: it and the ones after it are deleted.', 'Prima vai su una mossa: verrà eliminata insieme a quelle dopo.')); })]) })); }
  function load() {
    const t = h('textarea', { id: 'load-text', rows: 9, placeholder: 'Paste a PGN or a FEN', spellcheck: 'false', 'aria-label': 'PGN or FEN' });
    dialog('Load a game or position', t, [{ label: 'Cancel' }, { label: 'Load', main: true, run: () => {
      const v = t.value.trim(); if (!v) { t.focus(); toast(L('Paste a game or a position first.', 'Prima incolla una partita o una posizione.')); return false; }
      try { reload(/^[pnbrqkPNBRQK1-8/]+\s+[wb]/.test(v) ? new GameTree(new C.Position(v).fen()) : parsePgn(splitPgn(v)[0], true)); } catch (e) { toast(e.message); return false; }
    } }]);
  }
  fill(side, h('div.pad.tools', toggle('Engine', live.on, v => { live.on = v; Store.set('engineOn', v); if (!v) live.stop(); show(view); }), h('label', { for: 'nlines' }, 'Lines'), h('select', { id: 'nlines', onchange: e => { lines = +e.target.value; Store.set('lines', lines); show(view); } }, [1, 2, 3, 4, 5].map(n => h('option', { value: n, selected: n === lines }, n)))),
    engineBox, h('div.pad.tight', name, book), list.el, typeMove(t => play(new C.Position(view.fen).parse(t) ? C.uci(new C.Position(view.fen).parse(t)) : '')),
    h('div.row.pad', button('Load', load, 'small'), button('Set up position', () => editor(view.fen, f => reload(new GameTree(f))), 'small'), button('Copy FEN', () => copy(view.fen, 'FEN'), 'small'), button('Copy PGN', () => copy(tree.pgn(), 'PGN'), 'small'), button('Clear', () => reload(new GameTree()), 'small'),
      button('Play from here', () => location.hash = '#/play?bot=' + Store.get('setup', { bot: 'bramble' }).bot + '&fen=' + encodeURIComponent(view.fen), 'small')));
  root.append(h('div.table', mid, side)); view = tree.root; layout(); list.render(tree); show(tree.root); setKeys({ ...arrowKeys(go), f: () => { board.flip(); show(view); } });
  return () => { dead = true; live.stop(); };
}

// Position editor: pick a piece, then click squares.
function editor(fen, done) {
  const cells = {}, parts = fen.split(' '); let tool = 'wP';
  const st = {}; { const p = new C.Position(fen); for (let s = 0; s < 128; s++) if (!(s & 0x88) && p.board[s]) st[C.sqName(s)] = pieceClass(p.board[s]); }
  const grid = h('div.edit-grid'), pal = h('div.palette', { role: 'group', 'aria-label': 'Pieces' });
  const names = L({ P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }, { P: 'Pedone', N: 'Cavallo', B: 'Alfiere', R: 'Torre', Q: 'Donna', K: 'Re' });
  const label = k => L((k[0] === 'w' ? 'White ' : 'Black ') + names[k[1]], names[k[1]] + (/[RQ]/.test(k[1]) ? (k[0] === 'w' ? ' bianca' : ' nera') : (k[0] === 'w' ? ' bianco' : ' nero')));
  const draw = () => { for (const q in cells) { cells[q].className = 'cell ' + (((q.charCodeAt(0) + +q[1]) & 1) ? '' : 'dk ') + (st[q] || ''); cells[q].setAttribute('aria-label', q + (st[q] ? ' ' + label(st[q]).toLowerCase() : L(' empty', ' vuota'))); } };
  for (let r = 8; r; r--) for (const f of 'abcdefgh') { const q = f + r; grid.append(cells[q] = h('button', { onclick: () => { if (tool === 'x' || st[q] === tool) delete st[q]; else st[q] = tool; draw(); } })); }
  const drawPal = () => fill(pal, ['w', 'b'].flatMap(c => [...'KQRBNP'].map(k => c + k)).map(k => h('button.' + k, { 'aria-label': label(k), 'aria-pressed': String(tool === k), onclick: () => { tool = k; drawPal(); } })), h('button', { 'aria-label': 'Eraser', 'aria-pressed': String(tool === 'x'), svg: icon('cross'), onclick: () => { tool = 'x'; drawPal(); } }));
  let turn = parts[1]; const rights = {}; 'KQkq'.split('').forEach(k => rights[k] = parts[2].includes(k));
  draw(); drawPal();
  const d = dialog('Set up a position', h('div.editor', grid, pal,
    h('div.row', segmented([['w', 'White to move'], ['b', 'Black to move']], turn, v => turn = v, 'Side to move')),
    h('div.row', h('span', 'Castling'), [['K', 'White short'], ['Q', 'White long'], ['k', 'Black short'], ['q', 'Black long']].map(([k, l]) => h('label.check', h('input', { type: 'checkbox', checked: rights[k], onchange: e => rights[k] = e.target.checked }), l))),
    h('div.row', button('Empty board', () => { for (const q in st) delete st[q]; draw(); }, 'small'), button('Starting position', () => { d.close(); editor(C.START, done); }, 'small'))),
    [{ label: 'Cancel' }, { label: 'Use position', main: true, run: () => {
      const rows = []; for (let r = 8; r; r--) { let s = '', gap = 0; for (const f of 'abcdefgh') { const x = st[f + r]; if (!x) { gap++; continue; } if (gap) s += gap; gap = 0; s += x[0] === 'w' ? x[1] : x[1].toLowerCase(); } rows.push(s + (gap || '')); }
      const t = `${rows.join('/')} ${turn} ${'KQkq'.split('').filter(k => rights[k]).join('') || '-'} - 0 1`;
      try {
        const v = Object.values(st);
        if (v.filter(x => x === 'wK').length !== 1 || v.filter(x => x === 'bK').length !== 1) throw new Error('Each side needs exactly one king.');
        if (/[pP]/.test(rows[0] + rows[7])) throw new Error('Pawns cannot stand on the first or last rank.');
        const p = new C.Position(t); if (p.attacked(p.king[p.turn ^ 1], p.turn)) throw new Error('The side not to move is in check.');
        done(p.fen());
      } catch (e) { toast(e.message); return false; }
    } }]);
}
