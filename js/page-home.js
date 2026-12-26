'use strict';
function pageHome(root) {
  const p = Profile.get(), games = Games.all(), cur = Store.get('current', null), daily = dailyPuzzle(), solved = p.days[dayKey()];
  const flock = BOTS.slice(0, 12);
  const wire = h('div.wire', flock.map(b => h('a', { href: '#/play?bot=' + b.id, title: L(`Play ${b.name}, about ${b.elo}`, `Gioca contro ${b.name}, circa ${b.elo}`), 'aria-label': L(`Play ${b.name} the ${b.kind}, rated about ${b.elo}`, `Gioca contro ${b.name}, ${b.kind}, punteggio circa ${b.elo}`), svg: birdSvg(b, true) + `<span>${b.elo}</span>` })));
  root.append(
    h('section.hero',
      h('div.hero-text',
        h('h1', 'Twelve birds are waiting for a game'),
        h('p', 'Play one, then have the engine go through every move with you.'),
        h('div.row', cur ? h('a.btn.primary', { href: '#/play' }, 'Continue your game') : h('a.btn.primary', { href: '#/play' }, 'New game'), h('a.btn', { href: '#/games?import' }, 'Review a game you played elsewhere'))),
      wire),
    h('section.home-grid',
      h('div.daily',
        h('a.daily-board', { href: '#/puzzles/daily', 'aria-label': 'Open today’s puzzle' }, daily ? miniBoard(daily.fen, daily.fen.split(' ')[1] === 'b') : null),
        h('div', h('h2', 'Puzzle of the day'), h('p', daily ? (daily.fen.split(' ')[1] === 'b' ? L('Black', 'Il Nero') : L('White', 'Il Bianco')) + L(` to play. Rated ${daily.r}.`, ` muove. Difficoltà ${daily.r}.`) : ''),
          h('a.btn' + (solved ? '' : '.primary'), { href: '#/puzzles/daily' }, solved ? 'Solved. See it again' : 'Solve it'))),
      h('div.figures',
        h('a', { href: '#/insights' }, h('b', p.rating), h('span', 'Game rating')),
        h('a', { href: '#/puzzles' }, h('b', p.puzzle), h('span', 'Puzzle rating')),
        h('a', { href: '#/puzzles' }, h('b', p.solved), h('span', 'Puzzles solved')),
        h('a', { href: '#/learn' }, h('b', Object.keys(p.lessons).length + '/' + LESSONS.length), h('span', 'Lessons done'))),
      h('div.recent',
        h('div.head', h('h2', 'Recent games'), games.length ? h('a', { href: '#/games' }, 'All games') : null),
        games.length ? gameRows(games.slice(0, 5)) : h('p.mute', 'Finished games appear here, ready to review.'))));
}
function gameRows(list, onDelete) {
  return h('div.rows', list.map(g => {
    const won = g.you && (g.result === '1-0' ? g.you === 'w' : g.result === '0-1' ? g.you === 'b' : null), draw = g.result === '1/2-1/2';
    return h('div.grow',
      h('i.res.' + (draw ? 'd' : won ? 'w' : won === false ? 'l' : 'n'), draw ? '½' : won ? 'W' : won === false ? 'L' : g.result === '1-0' ? '1' : g.result === '0-1' ? '0' : '·'),
      h('div', h('strong', tr(g.white) + ' – ' + tr(g.black)), h('span.mute', [opName(g.opening), plural(Math.ceil(g.moves.length / 2), 'move'), fmtDate(g.date)].filter(Boolean).join(' · '))),
      g.review && g.you && g.review.acc[g.you] != null ? h('b.acc', { title: 'Your accuracy' }, nf(g.review.acc[g.you]) + '%') : null,
      h('a.btn.small' + (g.review ? '' : '.primary'), { href: '#/review/' + g.id }, g.review ? 'Open' : 'Review'),
      onDelete ? iconButton('trash', 'Delete game', () => onDelete(g)) : null);
  }));
}
