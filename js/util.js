/* Shared helpers: DOM builder, storage, sound, formatting. */
'use strict';
const C = ChessCore();

// h('div.card', { onclick }, 'text', node, [nodes])
function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props != null && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const s in v) el.style.setProperty(s, v[s]);
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'svg') el.innerHTML = v;            // trusted, app-made markup only
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : k === 'title' || k === 'aria-label' || k === 'placeholder' ? tr(v) : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(k.nodeType ? k : tr(String(k)));
  }
  return el;
}
const fill = (el, ...kids) => { el.textContent = ''; return add(el, kids); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sample = a => a[Math.random() * a.length | 0];

/* ---------- storage ---------- */
const Store = {
  cache: {},
  get(key, fallback) {
    if (!(key in this.cache)) {
      let v = null;
      try { v = JSON.parse(localStorage.getItem('outpost.' + key)); } catch (e) { /* private mode or bad data */ }
      this.cache[key] = v;
    }
    return this.cache[key] ?? fallback;   // the fallback is not kept: each caller has its own
  },
  set(key, v) {
    this.cache[key] = v;
    try { localStorage.setItem('outpost.' + key, JSON.stringify(v)); return true; }
    catch (e) { toast('Browser storage is full or blocked, so this may not be saved.'); return false; }
  },
};
// Another tab saved something: read it again instead of writing old data over it.
addEventListener('storage', e => { if (!e.key) Store.cache = {}; else if (e.key.startsWith('outpost.')) delete Store.cache[e.key.slice(8)]; });
const DEFAULTS = { theme: 'system', board: 'clay', coords: true, sound: true, dots: true, anim: 180, autoQueen: false, depth: 'standard', name: 'You', notation: 'local', coach: 'otis' };
const Settings = new Proxy({}, {
  get: (_, k) => ({ ...DEFAULTS, ...Store.get('settings', {}) })[k],
  set: (_, k, v) => { Store.set('settings', { ...Store.get('settings', {}), [k]: v }); applySettings(); return true; },
});
function applySettings() {
  const r = document.documentElement;
  if (Settings.theme === 'system') delete r.dataset.theme; else r.dataset.theme = Settings.theme;
  r.dataset.board = Settings.board;
  r.style.setProperty('--anim', Settings.anim + 'ms');
  r.classList.toggle('no-coords', !Settings.coords);
  r.classList.toggle('no-dots', !Settings.dots);
}

const Profile = {
  get() { return { rating: 800, games: 0, puzzle: 800, solved: 0, failed: 0, streak: 0, bestStreak: 0, rush: {}, seen: [], days: {}, lessons: {}, drills: {}, lines: {}, vision: 0, history: [], ...Store.get('profile', {}) }; },
  update(patch) { const p = { ...this.get(), ...patch }; Store.set('profile', p); return p; },
  elo(mine, theirs, score, k) { return Math.max(100, Math.round(mine + k * (score - 1 / (1 + 10 ** ((theirs - mine) / 400))))); },
};

const Games = {
  all() { return Store.get('games', []); },
  find(id) { return this.all().find(g => g.id === id); },
  save(g) {
    const list = this.all().filter(x => x.id !== g.id);
    list.push(g); list.sort((a, b) => b.date - a.date);
    Store.set('games', list.slice(0, 600));
    return g;
  },
  addMany(gs) {
    const have = new Set(this.all().map(g => g.id)), fresh = gs.filter(g => !have.has(g.id));
    Store.set('games', this.all().concat(fresh).sort((a, b) => b.date - a.date).slice(0, 600));
    return fresh.length;
  },
  remove(id) { Store.set('games', this.all().filter(g => g.id !== id)); },
};
const newId = () => Date.now().toString(36) + (Math.random() * 1e6 | 0).toString(36);

/* ---------- sound: small synthesised wood knocks ---------- */
const Sound = {
  ctx: null,
  knock(at, freq, gain, len) {
    const x = this.ctx, o = x.createOscillator(), g = x.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(freq * 0.55, at + len);
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(g).connect(x.destination); o.start(at); o.stop(at + len);
    if (!this.noise) {
      this.noise = x.createBuffer(1, 2000, x.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    }
    const n = x.createBufferSource(), f = x.createBiquadFilter(), ng = x.createGain();
    n.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq * 6; ng.gain.value = gain * 0.9;
    n.connect(f).connect(ng).connect(x.destination); n.start(at);
  },
  tone(at, freq, gain, len) {
    const x = this.ctx, o = x.createOscillator(), g = x.createGain();
    o.frequency.value = freq; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.015); g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(g).connect(x.destination); o.start(at); o.stop(at + len);
  },
  play(kind) {
    if (!Settings.sound) return;
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state !== 'running') this.ctx.resume();   // iPhones also report 'interrupted'
      const t = this.ctx.currentTime + 0.005;
      if (kind === 'move') this.knock(t, 230, 0.32, 0.09);
      else if (kind === 'capture') { this.knock(t, 320, 0.36, 0.07); this.knock(t + 0.055, 190, 0.34, 0.1); }
      else if (kind === 'castle') { this.knock(t, 230, 0.3, 0.08); this.knock(t + 0.11, 250, 0.3, 0.08); }
      else if (kind === 'check') { this.knock(t, 260, 0.32, 0.08); this.tone(t + 0.03, 740, 0.09, 0.22); }
      else if (kind === 'good') { this.tone(t, 587, 0.1, 0.16); this.tone(t + 0.1, 880, 0.1, 0.28); }
      else if (kind === 'bad') { this.tone(t, 233, 0.13, 0.2); this.tone(t + 0.1, 185, 0.13, 0.3); }
      else if (kind === 'end') [392, 494, 587].forEach((f, i) => this.tone(t + i * 0.07, f, 0.08, 0.6));
      else if (kind === 'low') this.tone(t, 988, 0.07, 0.12);
    } catch (e) { /* audio unavailable */ }
  },
  forMove(san) { this.play(/[+#]/.test(san) ? 'check' : san.includes('x') ? 'capture' : san.startsWith('O') ? 'castle' : 'move'); },
};

/* ---------- small interface pieces ---------- */
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = tr(msg); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
const announce = msg => { const l = document.getElementById('live'); if (l) l.textContent = tr(msg); };
function dialog(title, body, actions) {
  const d = h('dialog', { 'aria-label': title },
    h('h2', title), body,
    h('div.row.end', (actions || []).map(a => h('button' + (a.main ? '.primary' : ''), { onclick: () => { if (a.run && a.run() === false) return; d.close(); } }, a.label))));
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal();
  return d;
}
const button = (label, onclick, cls) => h('button' + (cls ? '.' + cls : ''), { onclick }, label);
const iconButton = (name, label, onclick) => h('button.icon', { onclick, title: label, 'aria-label': label, svg: icon(name) });
function segmented(options, value, onpick, label) {
  const el = h('div.seg', { role: 'group', 'aria-label': label });
  const draw = v => fill(el, options.map(([k, text]) => h('button', { 'aria-pressed': String(k === v), onclick: () => { draw(k); onpick(k); } }, text)));
  draw(value);
  return el;
}
const toggle = (label, on, onchange) => h('label.switch', h('span', label), h('input', { type: 'checkbox', checked: !!on, onchange: e => onchange(e.target.checked) }), h('i'));

const fmtDate = t => new Date(t).toLocaleDateString(IT ? 'it' : /^en/.test(navigator.language) ? undefined : 'en', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function fmtClock(ms) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60);
  if (m >= 60) return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  return m + ':' + String(s % 60).padStart(2, '0') + (ms < 10000 ? '.' + Math.floor(ms % 1000 / 100) : '');
}
// White-relative score, e.g. +1.4 or M3.
const fmtEval = e => !e ? '' : e.over === '1/2-1/2' ? '½' : e.mate ? (e.mate < 0 ? '−' : '') + 'M' + Math.abs(e.mate) : e.over ? '#' : (e.cp > 0 ? '+' : e.cp < 0 ? '−' : '') + (Math.abs(e.cp) / 100).toFixed(1);

const ICONS = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  play: 'M7 20h10M9 20c0-5-2-6-2-10V5h2.5v2.500h1.500V5h2v2.500h1.500V5H17v5c0 4-2 5-2 10',
  puzzle: 'M4 8h5c-1.500-4 5.500-4 4 0h5v4.500c4-1.500 4 5.500 0 4V20H4z',
  learn: 'M3 7l9-3.500L21 7l-9 3.500zM7 9v5c2 2.500 8 2.500 10 0V9M21 7v6',
  book: 'M12 6c-2-2-5-2-8-1.500V18c3-.5 6-.5 8 1.500 2-2 5-2 8-1.500V4.500C17 4 14 4 12 6zM12 6v13',
  analysis: 'M4 19V9M9.500 19V5M15 19v-7M20 19V8',
  games: 'M5 4h14v16H5zM8.500 8.500h7M8.500 12h7M8.500 15.500h4',
  insights: 'M4 17l5-6 4 3 7-9M15 5h5v5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  first: 'M18 6l-7 6 7 6M7 6v12', prev: 'M15 6l-7 6 7 6', next: 'M9 6l7 6-7 6', last: 'M6 6l7 6-7 6M17 6v12',
  run: 'M8 5l11 7-11 7z', pause: 'M8.500 5v14M15.500 5v14',
  flip: 'M7 4v14M7 18l-3-3M7 18l3-3M17 20V6M17 6l-3 3M17 6l3 3',
  hint: 'M9 18h6M10 21h4M8 14c-5-5-1-11 4-11s9 6 4 11z',
  undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10H9',
  flag: 'M6 21V4h12l-3 4 3 4H6', draw: 'M5 9h14M5 15h14',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  more: 'M5 7h14M5 12h14M5 17h14', plus: 'M12 5v14M5 12h14', check: 'M5 12.500l4.500 4.500L19 7', cross: 'M6 6l12 12M18 6 6 18',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;
