/* Original artwork: the Outpost piece set and the bird opponents. */
'use strict';
const PIECE_ART = (() => {
  const foot = 'M22 90c0-8 4-11 11-12h34c7 1 11 4 11 12z';
  // body = silhouette, line = engraved detail, lit = highlight along the left edge
  const shapes = {
    P: { body: ['M50 17a14.500 14.500 0 0 1 9.500 25.500c3 1 5 2.500 5 5.500H56c1 13 5 22 13 30H31c8-8 12-17 13-30h-8.500c0-3 2-4.500 5-5.500A14.500 14.500 0 0 1 50 17z', 'M25 90c0-8 4-11 10-12h30c6 1 10 4 10 12z'], line: 'M40 48h20', lit: 'M41 26a10 10 0 0 0-1 9' },
    R: { body: ['M27 17h11v8h7v-8h10v8h7v-8h11v19c0 4-3 6-7 7 1 14 3 25 7 35H27c4-10 6-21 7-35-4-1-7-3-7-7z', foot], line: 'M35 43h30M31 34h38', lit: 'M39 50c-.5 9-2 16-4 22' },
    N: { body: ['M43 12l8 9c17 4 27 18 27 37 0 8-2 14-5 20H31c0-13 7-19 15-27-5 2-9 3-12 7-2 3-5 4-8 2-4-2-7-6-6-10 1-5 7-10 10-17 2-6 4-10 9-13z', foot], line: 'M46 51c5-2 9-5 11-10M60 27c8 7 11 17 10 31', lit: 'M39 29l5-1', eye: [41, 32] },
    B: { body: ['M50 9a6 6 0 0 1 4.500 10C64 25 71 34 71 44c0 8-5 13-11 15 1 8 3 14 7 19H33c4-5 6-11 7-19-6-2-11-7-11-15 0-10 7-19 16.500-25A6 6 0 0 1 50 9z', foot], line: 'M40 59h20M52 40l10-11', lit: 'M36 45c0-6 3-11 7-15' },
    Q: { body: ['M50 12a6 6 0 0 1 3.500 10.800L60 41l11-16.500a5.500 5.500 0 1 1 6 1.500L71 57c-2 8-3 14 0 21H29c3-7 2-13 0-21l-6-31a5.500 5.500 0 1 1 6-1.500L40 41l6.500-18.200A6 6 0 0 1 50 12z', foot], line: 'M30 57c13-4 27-4 40 0M31 67c12-3 26-3 38 0', lit: 'M30 40l3 11' },
    K: { body: ['M46 7h8v7h7v8h-7v8c3 1 5 3 6 6 10-5 20 0 20 10 0 9-7 14-9 21-1 4-1 7 0 11H29c1-4 1-7 0-11-2-7-9-12-9-21 0-10 10-15 20-10 1-3 3-5 6-6v-8h-7v-8h7z', foot], line: 'M30 65c13-4 27-4 40 0M50 38c-3 6-3 14 0 22 3-8 3-16 0-22', lit: 'M27 45c0 5 3 8 5 13' },
  };
  const tone = { w: { f: '#fdf8ec', s: '#22363a', l: '#22363a', h: '#ffffff', sh: '#dccfb8' }, b: { f: '#2b3f45', s: '#0c181b', l: '#a9c0c0', h: '#6d8a8f', sh: '#1a2b30' } };
  const out = {};
  for (const c of ['w', 'b']) for (const k in shapes) {
    const p = shapes[k], t = tone[c], id = c + k;
    out[id] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="${id}">${p.body.map(d => `<path d="${d}"/>`).join('')}</clipPath></defs>` +
      `<g fill="${t.f}" stroke="${t.s}" stroke-width="4" stroke-linejoin="round">${p.body.map(d => `<path d="${d}"/>`).join('')}</g>` +
      `<g clip-path="url(#${id})"><path d="M58 0h50v100H50C64 74 64 40 58 0z" fill="${t.sh}"/></g>` +
      `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${p.body.map(d => `<path d="${d}" stroke="${t.s}" stroke-width="4"/>`).join('')}` +
      `<path d="${p.line}" stroke="${t.l}" stroke-width="3.200"/><path d="${p.lit}" stroke="${t.h}" stroke-width="3.600"/></g>` +
      (p.eye ? `<circle cx="${p.eye[0]}" cy="${p.eye[1]}" r="3" fill="${t.l}"/>` : '') + '</svg>';
  }
  return out;
})();
const pieceUrl = id => `url("data:image/svg+xml,${encodeURIComponent(PIECE_ART[id])}")`;
(function installPieceStyles() {
  const s = document.createElement('style');
  s.textContent = Object.keys(PIECE_ART).map(k => `.${k}{background-image:${pieceUrl(k)}}`).join('');
  document.head.append(s);
})();
const pieceClass = p => (p >> 3 ? 'b' : 'w') + C.LETTERS[p & 7];

/* A bird, drawn from a handful of traits. full = perched figure, else a portrait. */
let birdSerial = 0;
function birdSvg(b, full) {
  const a = b.art, id = 'bird' + ++birdSerial, r = a.head || 22, hx = 58, hy = 33;
  const bx = hx + r - 4, len = a.beak[0], deep = a.beak[1], hook = a.beak[2] || 0;
  const crest = {
    tuft: `<path d="M${hx - 12} ${hy - r + 5}C${hx - 22} ${hy - r - 10} ${hx - 30} ${hy - r - 8} ${hx - 34} ${hy - r - 2}c8 0 10 6 14 14z" fill="${a.cap}"/>`,
    ears: `<path d="M${hx - 17} ${hy - 12}l-5-20 18 9zM${hx + 15} ${hy - 13}l7-18-18 8z" fill="${a.cap}"/>`,
    plume: `<path d="M${hx - 6} ${hy - r + 3}c-14-7-26-3-36 5 12-2 22 3 28 9z" fill="${a.mark}"/>`,
    spikes: `<path d="M${hx - 14} ${hy - 14}l-9-13 13 5-1-13 11 11z" fill="${a.cap}"/>`,
  }[a.crest] || '';
  const body = `
    <path d="M32 84 ${a.tail || '4 116 20 121'} 48 102z" fill="${a.wing}"/>
    <path d="M42 40C24 54 15 76 25 95c10 14 38 15 50 1 12-15 12-38 4-54z" fill="${a.body}"/>
    <path d="M79 42c8 16 8 39-4 54-7 8-20 11-31 9 18-9 24-32 20-58z" fill="${a.belly}"/>
    <path d="M37 56C21 70 19 90 32 99c17-4 26-22 21-41-5-5-11-5-16-2z" fill="${a.wing}"/>
    <path d="M27 82c8 1 15-3 20-11M29 91c8 0 14-3 18-9" fill="none" stroke="${a.body}" stroke-width="2.500" stroke-linecap="round"/>`;
  const eye = a.eye || 5.5, head = `<g class="bh">${crest}
    <clipPath id="${id}"><circle cx="${hx}" cy="${hy}" r="${r}"/></clipPath>
    <path d="M${bx} ${hy - deep}Q${bx + len * .7} ${hy - deep} ${bx + len} ${hy + 3 + hook}Q${bx + len * .5} ${hy + 3} ${bx} ${hy + deep}z" fill="${a.bill}"/>
    <path d="M${bx} ${hy + 2}Q${bx + len * .6} ${hy + 2} ${bx + len} ${hy + 3 + hook}Q${bx + len * .5} ${hy + deep} ${bx} ${hy + deep}z" fill="#000" opacity=".2"/>
    <circle cx="${hx}" cy="${hy}" r="${r}" fill="${a.face}"/>
    <g clip-path="url(#${id})"><path d="M${hx - 30} ${hy - 30}h60v${a.capLow || 22}q-26-8-34 10-6 12-26 18z" fill="${a.cap}"/>
      ${a.mask ? `<path d="M${hx - 26} ${hy + 3}q24-18 50-6v9q-28-6-50 9z" fill="${a.mark}"/>` : ''}
      ${a.disc ? `<ellipse cx="${hx + 6}" cy="${hy + 1}" rx="15" ry="16" fill="${a.mark}"/>` : ''}
      ${a.bib ? `<path d="M${hx - 8} ${hy + 30}q2-18 34-16v20z" fill="${a.mark}"/>` : ''}</g>
    <circle cx="${hx + 9}" cy="${hy - 1}" r="${a.eye || 5.5}" fill="${a.ring || '#fff'}"/><circle cx="${hx + 10.500}" cy="${hy - 1}" r="${(a.eye || 5.5) * .6}" fill="#12191b"/><circle cx="${hx + 11.500}" cy="${hy - 2.500}" r="1.300" fill="#fff"/>
    ${a.brow ? `<path d="M${hx + 1} ${hy - 9}l15 4" stroke="${a.cap}" stroke-width="4" stroke-linecap="round"/>` : ''}
    <path class="lid" d="M${hx + 8.4 - eye} ${hy - .5}a${eye + .6} ${eye + .6} 0 0 1 ${2 * eye + 1.2} 0z" fill="${a.cap}"/></g>`;
  if (full) return `<svg viewBox="0 -8 106 134" aria-hidden="true"><path d="M50 102v18M61 102v18M45 121h9M57 121h9" stroke="#e8a13c" stroke-width="3" stroke-linecap="round"/>${body}${head}</svg>`;
  return `<svg viewBox="10 -6 96 96" aria-hidden="true"><rect x="10" y="-6" width="96" height="96" fill="${b.bg}"/>${body}${head}</svg>`;
}

const BOTS = [
  { id: 'pip', name: 'Pip', kind: 'wren', elo: 250, bg: '#f7c65b', line: 'Just learned how the knight moves. Mostly.', depth: 1, noise: 260, slip: .3, style: { pawn: 30 }, art: { body: '#a9683c', belly: '#ecd3a8', wing: '#7b4526', face: '#c98a55', cap: '#7b4526', bill: '#5d4630', beak: [12, 4], tail: '16 62 6 74' } },
  { id: 'dot', name: 'Dot', kind: 'sparrow', elo: 450, bg: '#9fd0c4', line: 'Brings the queen out early and hopes for the best.', depth: 1, noise: 170, slip: .18, style: { queen: 45 }, art: { body: '#9b7a5f', belly: '#ece4d6', wing: '#5f4433', face: '#ece4d6', cap: '#8a4b2f', bill: '#3b3330', beak: [11, 6], bib: 1, mark: '#2b2422' } },
  { id: 'bramble', name: 'Bramble', kind: 'robin', elo: 650, bg: '#bcd7a0', line: 'Pushes pawns and defends every one of them.', depth: 2, noise: 145, slip: .12, style: { pawn: 35 }, art: { body: '#7c6a56', belly: '#e8622f', wing: '#5a4a3a', face: '#e8622f', cap: '#7c6a56', capLow: 18, bill: '#3a2f28', beak: [11, 4] } },
  { id: 'mags', name: 'Mags', kind: 'magpie', elo: 850, bg: '#f2a38c', line: 'Takes anything shiny. Check your loose pieces.', depth: 2, noise: 105, slip: .08, style: { capture: 45 }, art: { body: '#1f2c3a', belly: '#ffffff', wing: '#2c6d8f', face: '#1f2c3a', cap: '#141d27', bill: '#10161c', beak: [17, 5] } },
  { id: 'puck', name: 'Puck', kind: 'puffin', elo: 1050, bg: '#7fb6d9', line: 'Castles, develops, then belly-flops into the attack.', depth: 3, noise: 85, slip: .06, style: { castle: 60, attack: 8 }, art: { body: '#20262d', belly: '#ffffff', wing: '#12171c', face: '#f6f4ee', cap: '#20262d', capLow: 18, bill: '#f0642c', beak: [19, 12, 2], ring: '#f0642c' } },
  { id: 'juno', name: 'Juno', kind: 'jay', elo: 1250, bg: '#f6d9a8', line: 'Gives check first and works out why afterwards.', depth: 3, noise: 60, slip: .035, style: { attack: 22 }, art: { body: '#4a86c5', belly: '#e6edf2', wing: '#24548c', face: '#e6edf2', cap: '#2d68a8', crest: 'tuft', bill: '#222b33', beak: [15, 5], mask: 1, mark: '#1a2f45' } },
  { id: 'cato', name: 'Cato', kind: 'crow', elo: 1450, bg: '#d9c7ea', line: 'Sets small traps and remembers which ones worked.', depth: 4, noise: 48, slip: .02, style: { attack: 6, capture: 8 }, art: { body: '#2f3340', belly: '#3f4555', wing: '#1c1f29', face: '#3a3f4e', cap: '#23262f', bill: '#15171d', beak: [21, 7, 3] } },
  { id: 'ingrid', name: 'Ingrid', kind: 'heron', elo: 1650, bg: '#8ccab8', line: 'Waits. Improves a piece. Waits again.', depth: 5, noise: 34, slip: .008, style: { castle: 40, capture: -10 }, art: { body: '#8fa3b3', belly: '#f2f4f3', wing: '#61788c', face: '#f7f7f4', cap: '#f7f7f4', capLow: 12, crest: 'plume', mark: '#22303c', mask: 1, bill: '#e9a436', beak: [33, 5], head: 19 } },
  { id: 'otis', name: 'Otis', kind: 'owl', elo: 1850, bg: '#54627f', line: 'Trades down and beats you in the endgame.', depth: 6, noise: 22, slip: 0, style: { trade: 28 }, art: { body: '#8a6242', belly: '#e2c79c', wing: '#5f3f28', face: '#a97a52', cap: '#6c492f', crest: 'ears', disc: 1, mark: '#edd9b5', bill: '#d9a441', beak: [9, 5, 4], eye: 9, ring: '#ffc53d', head: 24 } },
  { id: 'vesper', name: 'Vesper', kind: 'nightjar', elo: 2000, bg: '#c96f58', line: 'Quiet moves, sudden endings.', depth: 7, noise: 10, slip: 0, style: { attack: 6 }, art: { body: '#6a5a54', belly: '#b9a692', wing: '#3f3431', face: '#8a776c', cap: '#4a3d39', bill: '#2a2220', beak: [9, 5, 2], eye: 8, ring: '#e9502b', bib: 1, mark: '#eadfd0' } },
  { id: 'corvin', name: 'Corvin', kind: 'rook', elo: 2150, bg: '#e9b93f', line: 'Yes, the bird is called a rook. No, he is not tired of the joke.', depth: 9, noise: 0, slip: 0, time: 500, style: {}, art: { body: '#22283a', belly: '#343d58', wing: '#141826', face: '#2b3249', cap: '#1a1f2e', bill: '#c9c3b8', beak: [23, 8, 3], crest: 'spikes' } },
  { id: 'sable', name: 'Sable', kind: 'peregrine', elo: 2300, bg: '#e4efe9', line: 'The full engine. No mercy, no mistakes on purpose.', depth: 40, noise: 0, slip: 0, time: 2500, style: {}, art: { body: '#51647a', belly: '#f0e7d6', wing: '#2f3d4e', face: '#f4eee1', cap: '#2b3746', capLow: 26, brow: 1, bill: '#f1b93a', beak: [12, 8, 7], ring: '#f1c84a' } },
];
const botById = id => BOTS.find(b => b.id === id);
const avatar = (b, cls) => h('span.avatar' + (cls ? '.' + cls : ''), { svg: birdSvg(b) });
