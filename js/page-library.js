'use strict';
/* ---------- openings ---------- */
function pageOpenings(root, params) {
  Book.build();
  const tree = new GameTree(), board = new Board({ movable: 'both', onMove: u => play(u) }); let view = tree.root;
  const name = h('div.pad'), table = h('div.pad'), results = h('div.list.scrolly'), q = h('input', { id: 'find-opening', type: 'search', 'aria-label': 'Search openings', oninput: () => search() });
  q.placeholder = L(`Search ${OPENING_LINES.length} openings`, `Cerca tra ${OPENING_LINES.length} aperture`);
  const mine = new Map(), started = Games.all().filter(g => g.you && !g.start);
  started.forEach(g => { const t = new GameTree(); let n = t.root; const s = g.result === '1/2-1/2' ? 1 : (g.result === '1-0') === (g.you === 'w') ? 0 : g.result === '*' ? -1 : 2; for (const san of g.moves.slice(0, 16)) { const k = t.add(n, san); if (!k) break; const key = Book.key(n.fen); let e = mine.get(key); if (!e) mine.set(key, e = new Map()); const r = e.get(k.uci) || [0, 0, 0]; if (s >= 0) r[s]++; e.set(k.uci, r); n = k; } });
  function play(u) { const n = tree.add(view, u); if (n) { Sound.forMove(n.san); show(n); } }
  function show(n) {
    view = n; board.set(n.fen, { last: n.uci || null, instant: board.instantNext }); board.instantNext = false;
    const path = tree.path(n), o = Book.classify(path), here = Book.name(n.fen), i = here ? OPENING_LINES.indexOf(here) : -1;
    fill(name, h('h1', o ? opName(o.name) : 'Openings'), h('p.line', n.parent ? Coach.sans(C.START, path.slice(1).map(x => x.uci), 60) : 'Play a move, or pick an opening below.'), i >= 0 ? h('div.row', h('a.btn.small.primary', { href: `#/learn/line/${i}` }, 'Practise this line'), h('a.btn.small', { href: '#/analysis?fen=' + encodeURIComponent(n.fen) }, 'Analyse')) : null);
    const ms = Book.moves(n.fen), own = mine.get(Book.key(n.fen)) || new Map(), sum = ms.reduce((a, m) => a + m.n, 0);
    board.setArrows(ms.slice(0, 4).map((m, k) => ({ uci: m.uci, kind: k ? 'alt' : 'best' })).reverse());
    fill(table, ms.length ? h('table.book', h('thead', h('tr', h('th', 'Move'), h('th', 'Leads to'), h('th', 'Named lines'), h('th', 'Your games'))), h('tbody', ms.map(m => {
      const p = new C.Position(n.fen); p.make(p.parse(m.uci)); const k = Book.name(p.fen()), r = own.get(m.uci);
      return h('tr', { onclick: () => play(m.uci) }, h('td', h('button.link', sn(m.san))), h('td', k ? opName(k.name) : ''), h('td', h('span.meter', h('i', { style: { width: m.n / sum * 100 + '%' } })), m.n), h('td', r ? `+${r[0]} =${r[1]} −${r[2]}` : ''));
    }))) : h('p.mute', 'Out of the book here. Open the position in analysis to keep going with the engine.'));
  }
  const go = to => { const n = stepNode(view, to); if (n !== view) show(n); };
  function search() { const s = q.value.trim().toLowerCase(), hits = OPENING_LINES.filter(o => !s || (o.eco + ' ' + o.name + ' ' + opName(o.name)).toLowerCase().includes(s)); fill(results, hits.slice(0, 80).map(o => h('button', { onclick: () => { show(tree.addSans(o.moves)); if (innerWidth <= 760) scrollTo(0, 0); } }, h('b', o.eco), opName(o.name)))); if (!hits.length) fill(results, h('p.mute', 'Nothing matches that.')); }
  root.append(h('div.table', h('div.stagehold', stage(board, { under: navButtons(go, iconButton('flip', 'Flip board', () => { board.flip(); show(view); })) })), h('aside.panel.side', name, table, h('div.pad', q), results)));
  search(); show(tree.root); setKeys({ ...arrowKeys(go), f: () => { board.flip(); show(view); } });
}

/* ---------- games ---------- */
function pageGames(root, params) {
  let f = 'all'; const listEl = h('div'), name = h('input', { id: 'import-user', placeholder: 'Username', autocomplete: 'off', value: Store.get('importUser', '') }), status = h('p.mute', { role: 'status' });
  let site = Store.get('importSite', 'chesscom');
  const draw = () => {
    const all = Games.all(), g = all.filter(x => f === 'all' || (f === 'new' ? !x.review : f === 'done' ? !!x.review : x.source === 'import'));
    fill(listEl, h('div.head', h('h2', plural(g.length, 'game')), segmented([['all', 'All'], ['new', 'Not reviewed'], ['done', 'Reviewed'], ['import', 'Imported']], f, v => { f = v; draw(); }, 'Filter'), all.length ? button('Export PGN', () => download('outpost-games.pgn', all.map(x => gameTree(x).pgn()).join('\n')), 'small') : null),
      g.length ? gameRows(g.slice(0, 120), x => dialog('Delete this game?', h('p', `${tr(x.white)} – ${tr(x.black)}. ` + L('Its review is deleted too, and this cannot be undone.', 'Verrà eliminata anche l’analisi e non si può annullare.')), [{ label: 'Keep it' }, { label: 'Delete', main: true, run: () => { Games.remove(x.id); draw(); } }])) : h('p.mute', f === 'all' ? 'No games yet. Play one, or import some.' : 'Nothing in this list.'), g.length > 120 ? h('p.mute', 'Showing the latest 120.') : null);
  };
  async function fetchGames() {
    const user = name.value.trim(); if (!user) return name.focus();
    Store.set('importUser', user); Store.set('importSite', site); status.textContent = tr('Fetching…'); let texts = [];
    try {
      if (site === 'lichess') {
        const r = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=40`, { headers: { Accept: 'application/x-chess-pgn' } });
        if (!r.ok) throw new Error(r.status === 404 ? 'No player with that name.' : L('The site answered with an error (', 'Il sito ha risposto con un errore (') + r.status + ').'); texts = splitPgn(await r.text());
      } else {
        const r = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/archives`);
        if (!r.ok) throw new Error(r.status === 404 ? 'No player with that name.' : L('The site answered with an error (', 'Il sito ha risposto con un errore (') + r.status + ').');
        const months = (await r.json()).archives.filter(u => u.startsWith('https://api.chess.com/')).slice(-3).reverse();
        for (const m of months) { if (texts.length >= 40) break; const j = await (await fetch(m)).json(); texts.push(...j.games.filter(x => x.rules === 'chess' && x.pgn).map(x => x.pgn).reverse()); }
        texts = texts.slice(0, 40);
      }
      take(texts, user);
    } catch (e) { status.textContent = tr(e instanceof TypeError ? 'Could not reach the site. Check your connection, or paste the PGN instead.' : e.message); }
  }
  function take(texts, me) {
    const ok = []; let bad = 0; for (const t of texts) { try { ok.push(gameFromPgn(t, me)); } catch (e) { bad++; } }
    const n = Games.addMany(ok); status.textContent = L(`${plural(n, 'new game')} added${ok.length - n ? `, ${ok.length - n} already here` : ''}${bad ? `, ${bad} could not be read` : ''}.`, `${plural(n, 'new game')}${ok.length - n ? `, ${ok.length - n} già presenti` : ''}${bad ? `, ${bad} non leggibili` : ''}.`); draw(); return ok;
  }
  const pgn = h('textarea', { id: 'pgn-in', rows: 5, placeholder: '1. e4 e5 2. Nf3 …', spellcheck: 'false' });
  const file = h('input', { type: 'file', id: 'pgn-file', accept: '.pgn,.txt', onchange: async e => { const x = e.target.files[0]; if (x) take(splitPgn(await x.text()).slice(0, 300), name.value.trim()); e.target.value = ''; } });
  root.append(h('div.page', h('h1', 'Games'),
    h('details.panel.import', { open: 'import' in params || !Games.all().length }, h('summary', 'Import games'),
      h('div.two', h('div', h('h3', 'From your account elsewhere'), segmented([['chesscom', 'Chess.com'], ['lichess', 'Lichess']], site, v => site = v, 'Site'), h('div.row', h('label.sr', { for: 'import-user' }, 'Username'), name, button('Fetch latest 40', fetchGames, 'primary')), h('p.mute', 'Reads the public game list for that username. No login needed.'), status),
        h('div', h('h3', 'From a file or text'), h('label.sr', { for: 'pgn-in' }, 'PGN'), pgn, h('div.row', button('Import and review', () => { const g = take(splitPgn(pgn.value), name.value.trim()); if (g.length === 1) location.hash = '#/review/' + g[0].id + '?go'; else if (g.length) pgn.value = ''; }, 'primary'), h('label.btn', { for: 'pgn-file' }, 'Choose a file'), file)))), listEl));
  draw();
}

/* ---------- insights ---------- */
// One line, one axis, with a crosshair tooltip.
function lineChart(points, { min, max, fmt = v => v, label, dates }) {
  if (points.length < 2) return h('p.mute', 'Needs at least two games.');
  const lo = min ?? Math.floor((Math.min(...points) - 20) / 50) * 50, hi = max ?? Math.ceil((Math.max(...points) + 20) / 50) * 50, X = i => i / (points.length - 1) * 100, Y = v => 100 - (v - lo) / (hi - lo) * 100, mid = (lo + hi) / 2;
  const el = h('div.chart', { role: 'img', 'aria-label': L(`${label}: from ${fmt(points[0])} to ${fmt(points[points.length - 1])}`, `${tr(label)}: da ${fmt(points[0])} a ${fmt(points[points.length - 1])}`) }), dot = h('i.cdot'), tip = h('span.tip');
  const plot = h('div.plot'); plot.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="gridl" d="M0 0H100M0 50H100M0 100H100"/><path class="ln" d="M${points.map((v, i) => X(i).toFixed(2) + ' ' + Y(v).toFixed(2)).join('L')}"/></svg>`;
  const put = i => { dot.style.left = X(i) + '%'; dot.style.top = Y(points[i]) + '%'; };
  put(points.length - 1); plot.append(dot, tip);
  plot.addEventListener('pointermove', e => { const b = plot.getBoundingClientRect(), i = clamp(Math.round((e.clientX - b.left) / b.width * (points.length - 1)), 0, points.length - 1); put(i); tip.textContent = fmt(points[i]) + (dates ? '  ' + fmtDate(dates[i]) : ''); tip.style.left = clamp(X(i), 12, 88) + '%'; plot.classList.add('hot'); });
  plot.addEventListener('pointerleave', () => { plot.classList.remove('hot'); put(points.length - 1); });
  add(el, [h('div.yaxis', { 'aria-hidden': 'true' }, [hi, mid, lo].map(v => h('span', fmt(Math.round(v))))), plot]); return el;
}
function pageInsights(root) {
  const all = Games.all().filter(g => g.you && g.result !== '*').sort((a, b) => a.date - b.date), rev = all.filter(g => g.review), p = Profile.get();
  if (!all.length) return void root.append(h('div.empty', h('h1', 'Insights'), h('p', 'Your results, accuracy, openings and habits show up here once you have played or imported games.'), h('div.row', h('a.btn.primary', { href: '#/play' }, 'Play a game'), h('a.btn', { href: '#/games?import' }, 'Import games'))));
  const score = g => g.result === '1/2-1/2' ? 1 : (g.result === '1-0') === (g.you === 'w') ? 0 : 2, wdl = gs => gs.reduce((a, g) => (a[score(g)]++, a), [0, 0, 0]);
  const bar = (label, r) => { const n = r[0] + r[1] + r[2]; return h('div.wdl', h('span', label), h('div', { role: 'img', 'aria-label': L(`${r[0]} won, ${r[1]} drawn, ${r[2]} lost`, `${r[0]} ${r[0] === 1 ? 'vinta' : 'vinte'}, ${r[1]} ${r[1] === 1 ? 'patta' : 'patte'}, ${r[2]} ${r[2] === 1 ? 'persa' : 'perse'}`) }, r.map((v, i) => v ? h('i.r' + i, { style: { 'flex-grow': v }, title: `${v} ${L(['won', 'drawn', 'lost'], v === 1 ? ['vinta', 'patta', 'persa'] : ['vinte', 'patte', 'perse'])[i]}` }, v) : null)), h('b', n ? Math.round((r[0] + r[1] / 2) / n * 100) + '%' : '–')); };
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, acc = rev.map(g => g.review.acc[g.you]).filter(v => v != null);
  const mix = {}; for (const k in CLASSES) mix[k] = 0; const ph = [[], [], []];
  rev.forEach(g => { const c = Review.counts(g.review, g.you === 'w' ? 0 : 1, g.start && g.start.split(' ')[1] === 'b' ? 1 : 0); for (const k in c) mix[k] += c[k]; const nodes = gameTree(g).main(), f = Review.phases(nodes); g.review.moveAcc.forEach((a, i) => { if (i && nodes[i - 1].fen.split(' ')[1] === g.you) ph[f[i - 1]].push(a); }); });
  const total = Object.values(mix).reduce((a, b) => a + b, 0) || 1, top = Math.max(1, ...Object.values(mix)), ops = {};
  all.forEach(g => { if (g.opening) (ops[g.opening.split(',')[0]] = ops[g.opening.split(',')[0]] || []).push(g); });
  const phase = ph.map(avg), known = phase.map((v, i) => [v, i]).filter(x => x[0] != null).sort((a, b) => a[0] - b[0]), r = wdl(all);
  const finding = known.length > 1 && known[known.length - 1][0] - known[0][0] > 4 ? L(`Your ${['opening', 'middlegame', 'endgame'][known[0][1]]} is where points slip away`, `Perdi punti soprattutto ${['in apertura', 'nel mediogioco', 'nel finale'][known[0][1]]}`) : L('You score ', 'Il tuo rendimento è del ') + Math.round((r[0] + r[1] / 2) / all.length * 100) + L('% over ', '% su ') + plural(all.length, 'game');
  root.append(h('div.page', h('h1', finding),
    h('div.figures', h('div', h('b', all.length), h('span', 'Games')), h('div', h('b', Math.round((r[0] + r[1] / 2) / all.length * 100) + '%'), h('span', 'Score')), h('div', h('b', acc.length ? nf(avg(acc).toFixed(1)) : '–'), h('span', 'Average accuracy')), h('div', h('b', total > 1 ? nf(((mix.blunder + mix.mistake) / Math.max(1, rev.length)).toFixed(1)) : '–'), h('span', 'Mistakes and blunders a game'))),
    h('div.two',
      h('section', h('h2', 'Rating'), lineChart(p.history.map(x => x[1]), { label: 'Rating', dates: p.history.map(x => x[0]) })),
      h('section', h('h2', 'Accuracy by game'), lineChart(acc, { min: Math.max(0, Math.floor(Math.min(...acc, 60) / 10) * 10), max: 100, fmt: v => nf(v) + '%', label: 'Accuracy' })),
      h('section', h('h2', 'Results'), h('p.key', h('i.r0'), 'Won', h('i.r1'), 'Drawn', h('i.r2'), 'Lost', h('span', 'Score')), bar('White', wdl(all.filter(g => g.you === 'w'))), bar('Black', wdl(all.filter(g => g.you === 'b')))),
      h('section', h('h2', 'Accuracy by phase'), rev.length ? ['Opening', 'Middlegame', 'Endgame'].map((n, i) => h('div.hbar', h('span', n), h('div', h('i', { style: { width: (phase[i] || 0) + '%' } })), h('b', phase[i] == null ? '–' : phase[i].toFixed(0) + '%'))) : h('p.mute', 'Review a game to see this.')),
      h('section', h('h2', 'Openings'), Object.keys(ops).length ? [h('p.key', h('i.r0'), 'Won', h('i.r1'), 'Drawn', h('i.r2'), 'Lost', h('span', 'Score')), ...Object.entries(ops).sort((a, b) => b[1].length - a[1].length).slice(0, 7).map(([n, gs]) => bar(opName(n), wdl(gs)))] : h('p.mute', 'No named openings yet.')),
      h('section', h('h2', 'How you move'), rev.length ? Object.keys(CLASSES).filter(k => mix[k]).map(k => h('div.hbar', h('span', h('i.ic', { svg: classIcon(k) }), CLASSES[k].label), h('div', h('i', { style: { width: mix[k] / top * 100 + '%' } })), h('b', nf((mix[k] / total * 100).toFixed(mix[k] / total < .1 ? 1 : 0)) + '%'))) : h('p.mute', 'Review a game to see this.')))));
}

/* ---------- settings ---------- */
function pageSettings(root) {
  const boards = [['clay', 'Clay'], ['harbour', 'Harbour'], ['moss', 'Moss'], ['walnut', 'Walnut'], ['ink', 'Ink']], prev = h('div.preview', miniBoard('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'));
  const field = (l, c) => h('div.field', h('span', l), c);
  const backup = () => { const o = {}; for (const k of ['settings', 'profile', 'games']) o[k] = Store.get(k, null); download('outpost-backup.json', JSON.stringify(o)); };
  const restore = h('input', { type: 'file', id: 'restore', accept: '.json', onchange: async e => { try { const o = JSON.parse(await e.target.files[0].text()); if (!o || typeof o !== 'object' || !('profile' in o) || (o.games && !Array.isArray(o.games))) throw 0; for (const k of ['settings', 'profile', 'games']) if (o[k]) Store.set(k, o[k]); applySettings(); if (Settings.lang && Settings.lang !== LANG) return location.reload(); route(); toast('Backup restored.'); } catch (x) { toast('That file is not an Outpost backup.'); } e.target.value = ''; } });
  root.append(h('div.page.narrow', h('h1', 'Settings'), h('div.two', h('div',
    field(L('Language', 'Lingua'), segmented([['en', 'English'], ['it', 'Italiano']], LANG, setLanguage, 'Language')),
    IT ? field('Lettere dei pezzi', segmented([['local', 'Italiane (R D T A C)'], ['intl', 'Internazionali (K Q R B N)']], Settings.notation, v => { Settings.notation = v; location.reload(); }, 'Lettere dei pezzi')) : null,
    field('Theme', segmented([['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], Settings.theme, v => Settings.theme = v, 'Theme')),
    field('Board', segmented(boards, Settings.board, v => Settings.board = v, 'Board')),
    field('Piece speed', segmented([[0, 'None'], [120, 'Fast'], [180, 'Normal'], [320, 'Slow']], Settings.anim, v => Settings.anim = v, 'Piece speed')),
    field('Review depth', segmented([['quick', 'Quick'], ['standard', 'Standard'], ['deep', 'Deep']], Settings.depth, v => Settings.depth = v, 'Review depth')),
    h('div.field', h('label', { for: 'myname' }, 'Your name'), h('input', { id: 'myname', maxLength: 24, value: tr(Settings.name), onchange: e => { const v = e.target.value.trim(); Settings.name = !v || v === tr('You') ? 'You' : v; } })),
    toggle('Coordinates on the board', Settings.coords, v => Settings.coords = v), toggle('Show legal moves', Settings.dots, v => Settings.dots = v), toggle('Always promote to a queen', Settings.autoQueen, v => Settings.autoQueen = v), toggle('Sound', Settings.sound, v => { Settings.sound = v; Sound.play('move'); })), prev),
    h('h2', 'Your data'), h('p', 'Games, ratings and settings are kept in this browser only. Download a backup before clearing your browser or switching computers.'),
    h('p.mute', 'Analysis by Stockfish 19, free software under the GPL v3. ', h('a', { href: 'vendor/stockfish/NOTICE.txt' }, 'Credits and licence')),
    h('div.row', button('Download backup', backup), h('label.btn', { for: 'restore' }, 'Restore backup'), restore, button('Erase everything', () => dialog('Erase everything?', h('p', 'All games, reviews, ratings and settings in this browser are deleted. This cannot be undone.'), [{ label: 'Keep my data' }, { label: 'Erase', main: true, run: () => { Store.cache = {}; try { Object.keys(localStorage).filter(k => k.startsWith('outpost.')).forEach(k => localStorage.removeItem(k)); } catch (e) { /* blocked */ } applySettings(); location.hash = '#/'; } }])))));
}
