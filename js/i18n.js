/* Languages. Fixed texts are looked up by their English wording (see it.js);
 * sentences with values in them are written in both languages with L(). */
'use strict';
const LANG = (() => {
  let s = {}; try { s = JSON.parse(localStorage.getItem('outpost.settings')) || {}; } catch (e) { /* storage blocked */ }
  if (s.lang === 'it' || s.lang === 'en') return s.lang;
  return /^it\b/i.test(navigator.language || '') ? 'it' : 'en';
})();
const IT = LANG === 'it';
document.documentElement.lang = LANG;
const L = (en, it) => IT ? it : en;
const DICT = new Map(), OPENING_WORDS = {}, PLURALS = {};

function tr(s) {
  if (!IT) return s;
  const hit = DICT.get(s); if (hit !== undefined) return hit;
  const x = /^Rank (\d) (is not valid|does not add up)/.exec(s);
  return x ? `La traversa ${x[1]} ${x[2] === 'is not valid' ? 'non è valida' : 'non contiene 8 case'}.` : s;
}
function plural(n, w) {
  if (IT && PLURALS[w]) return n + ' ' + PLURALS[w][n === 1 ? 0 : 1];
  return n + ' ' + w + (n === 1 ? '' : 's');
}
// Opening names are translated part by part: "Sicilian Defence, Dragon".
const opName = n => IT && n ? n.split(', ').map(w => OPENING_WORDS[w] || w).join(', ') : n;
const nf = v => IT && v != null ? String(v).replace('.', ',') : v;   // decimal comma

/* Piece letters. Moves are stored in international notation and converted only
 * for display and typing: Re, Donna, Torre, Alfiere, Cavallo. */
const TO_IT = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' }, FROM_IT = { R: 'K', D: 'Q', T: 'R', A: 'B', C: 'N' };
const italianLetters = () => IT && Settings.notation !== 'intl';
const sn = s => s && italianLetters() ? s.replace(/[KQRBN]/g, c => TO_IT[c]) : s;
const unsn = s => italianLetters() ? s.replace(/^[RDTAC]|=[RDTAC]/g, c => c[0] === '=' ? '=' + FROM_IT[c[1]] : FROM_IT[c]) : s;
