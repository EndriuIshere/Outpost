/* Routing and the navigation rail. */
'use strict';
const ROUTES = { '': pageHome, play: pagePlay, review: pageReview, analysis: pageAnalysis, puzzles: pagePuzzles, learn: pageLearn, openings: pageOpenings, games: pageGames, insights: pageInsights, settings: pageSettings };
const NAV = [['', 'home', 'Home'], ['play', 'play', 'Play'], ['puzzles', 'puzzle', 'Puzzles'], ['learn', 'learn', 'Learn'], ['openings', 'book', 'Openings'], ['analysis', 'analysis', 'Analysis'], ['games', 'games', 'Games'], ['insights', 'insights', 'Insights'], ['settings', 'settings', 'Settings']];
let keys = {}, cleanup = null;
const setKeys = k => { keys = k; };
const swapCleanup = fn => { cleanup = fn; };

// Everything is drawn in one language, so switching saves and reloads the page.
function setLanguage(v) { if (v === LANG) return; Store.set('settings', { ...Store.get('settings', {}), lang: v }); location.reload(); }
document.querySelector('.skip').textContent = tr('Skip to content');

function route() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?'), parts = path.split('/'), page = parts[0];
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } } cleanup = null; keys = {};
  document.querySelectorAll('dialog').forEach(d => d.close());
  const main = fill(document.getElementById('main')), params = Object.fromEntries(new URLSearchParams(query || ''));
  main.className = 'p-' + (page || 'home');
  const active = page === 'review' ? 'games' : page;
  document.querySelectorAll('#nav a').forEach(a => { if (a.dataset.k === active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.getElementById('nav').classList.remove('open');
  const item = NAV.find(n => n[0] === active); document.title = (item && page ? tr(item[2]) + ' · ' : '') + 'Outpost Chess';
  try {
    const fn = ROUTES[page] || pageHome, before = cleanup, c = fn(main, params, ...parts.slice(1).map(decodeURIComponent));
    if (cleanup === before) cleanup = c || null;
  } catch (e) { console.error(e); fill(main, h('div.empty', h('h1', 'This page did not load'), h('p', e.message), h('a.btn.primary', { href: '#/' }, 'Home'))); }
  scrollTo(0, 0);
}
// On phones, the height left above the bar at the bottom. The board page sizes itself by it, so that
// board and comment fit together. The smallest value counts: browsers hide and show their own bars.
let fitWidth = 0, fitHeight = 0;
function measure() {
  if (innerWidth > 760 || /^(INPUT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName)) return;
  const nav = document.getElementById('nav'); if (nav.classList.contains('open')) return;
  const v = Math.floor(nav.getBoundingClientRect().top); if (v < 200) return;
  if (innerWidth !== fitWidth) { fitWidth = innerWidth; fitHeight = 0; }
  if (!fitHeight || v < fitHeight) { fitHeight = v; document.documentElement.style.setProperty('--avail', v + 'px'); }
}
addEventListener('resize', measure);
addEventListener('hashchange', route);
addEventListener('pagehide', () => { if (cleanup) { cleanup(); cleanup = null; } });
addEventListener('pageshow', e => { if (e.persisted) route(); });
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
  if (e.key === 'Enter' && /^(BUTTON|A)$/.test(e.target.tagName)) return;
  const f = keys[e.key]; if (f) { e.preventDefault(); f(); }
});
// iPhones ignore the viewport's zoom limits, so stop pinching and double tapping here too.
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
applySettings();
add(document.getElementById('nav'), [
  h('a.logo', { href: '#/', 'aria-label': 'Outpost, home', svg: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 5h4.500v3.500h2.500V5h4v3.500h2.500V5H25v8l-3.500 3v6l3.500 4H7l3.500-4v-6L7 13z"/></svg><span>Outpost</span>' }),
  ...NAV.map(([k, i, l], n) => h('a' + (n > 3 ? '.extra' : ''), { href: '#/' + k, 'data-k': k, svg: icon(i) + `<span>${tr(l)}</span>` })),
  h('button.lang.extra', { lang: IT ? 'en' : 'it', 'aria-label': IT ? 'Switch to English' : 'Passa all’italiano', onclick: () => setLanguage(IT ? 'en' : 'it'), svg: IT ? '<b>EN</b><span>English</span>' : '<b>IT</b><span>Italiano</span>' }),
  h('button.more', { 'aria-label': 'More pages', onclick: () => document.getElementById('nav').classList.toggle('open'), svg: icon('more') + `<span>${tr('More')}</span>` })]);
document.querySelector('#nav .logo').removeAttribute('data-k');
// A link to the page already open changes nothing in the address, so draw it again (the analysis board keeps its moves).
document.getElementById('nav').addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; document.getElementById('nav').classList.remove('open'); if (a.getAttribute('href') === (location.hash || '#/') && a.dataset.k !== 'analysis') route(); });
addEventListener('pointerdown', e => { if (!e.target.closest('#nav')) document.getElementById('nav').classList.remove('open'); });
measure(); route();
