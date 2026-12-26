/* Engine workers. Stockfish does the analysis; the built-in engine plays the
 * birds, and takes over analysis if Stockfish cannot run. Worker scripts are
 * assembled in the page so they load from file:// as well as from a server. */
'use strict';
const Engine = (() => {
  const src = `const core=(${ChessCore})();const engine=(${ChessEngine})(core);
    onmessage=e=>{const{id,op,fen,line,opts}=e.data;try{
      if(op==='play')postMessage({id,done:engine.play(fen,line,opts)});
      else postMessage({id,done:engine.analyse(fen,line,opts,opts.live?r=>postMessage({id,part:r}):null)});
    }catch(err){postMessage({id,error:String(err&&err.message||err)})}};`;
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));

  // The built-in engine.
  class Local {
    constructor() { this.job = null; this.n = 0; }
    boot() {
      this.w = new Worker(url);
      this.w.onmessage = e => {
        const j = this.job, d = e.data;
        if (!j || d.id !== j.id) return;
        if (d.part) return j.part && j.part(d.part);
        this.job = null;
        d.error ? j.no(new Error(d.error)) : j.ok(d.done);
      };
      this.w.onerror = e => { const j = this.job; this.job = null; this.stop(); if (j) j.no(new Error(e.message || 'The engine stopped.')); };
    }
    run(op, fen, line, opts, part) {
      if (this.job) this.stop();           // a search cannot be interrupted, so replace the worker
      if (!this.w) this.boot();
      return new Promise((ok, no) => {
        this.job = { id: ++this.n, ok, no, part };
        this.w.postMessage({ id: this.n, op, fen, line, opts });
      });
    }
    stop() {
      if (this.w) { this.w.terminate(); this.w = null; }
      const j = this.job; this.job = null;
      if (j) j.no(new Error('cancelled'));
    }
  }

  /* ---------- Stockfish ---------- */
  let loading = null, fishUrl = null, broken = typeof WebAssembly === 'undefined';
  // Fetches Stockfish the first time it is needed. Resolves to false if unavailable.
  function load() {
    if (broken) return Promise.resolve(false);
    return loading = loading || new Promise(done => {
      const s = document.createElement('script');
      s.src = 'vendor/stockfish/stockfish.data.js';
      s.onload = () => {
        const d = window.STOCKFISH;
        if (!d) { broken = true; return done(false); }
        // Its loader fetches the .wasm file, so hand it the bytes we already have.
        const boot = `(()=>{const s=atob("${d.wasm}"),b=new Uint8Array(s.length);for(let i=0;i<b.length;i++)b[i]=s.charCodeAt(i);
          self.fetch=()=>Promise.resolve(new Response(b,{headers:{'Content-Type':'application/wasm'}}))})();\n`;
        fishUrl = URL.createObjectURL(new Blob([boot, d.js], { type: 'text/javascript' }));
        api.name = 'Stockfish ' + d.version.split('.')[0]; delete window.STOCKFISH; done(true);
      };
      s.onerror = () => { broken = true; done(false); };
      document.head.append(s);
    });
  }

  class Fish {
    constructor() { this.job = null; this.next = null; }
    boot() {
      this.w = new Worker(fishUrl); this.lines = 1;
      this.w.onmessage = e => this.hear(String(e.data));
      this.w.onerror = e => { e.preventDefault(); const j = this.next || this.job; this.job = this.next = null; this.stop(); if (j) j.no(new Error('stockfish: ' + (e.message || 'stopped'))); };
      this.w.postMessage('uci'); this.w.postMessage('setoption name Hash value 32');
    }
    run(fen, line, opts, part) {
      const p = new C.Position(fen); for (const u of line || []) { const m = p.parse(u); if (!m) break; p.make(m); }
      const legal = p.legal().length;
      if (!legal) { this.halt(); return Promise.resolve({ lines: [], depth: 0, nodes: 0, time: 0, legal, over: p.inCheck() ? 'mate' : 'stalemate' }); }
      if (!this.w) this.boot();
      return new Promise((ok, no) => {
        const j = { fen, line, opts, part, legal, ok, no, want: Math.min(opts.lines || 1, legal), now: [], res: null };
        if (!this.job) return this.go(j);
        this.halt(); this.next = j;            // starts once the running search reports back
      });
    }
    // Ask the current search to finish early and drop its result.
    halt() {
      if (this.next) { this.next.no(new Error('cancelled')); this.next = null; }
      if (this.job && !this.job.dropped) { this.job.dropped = true; this.job.no(new Error('cancelled')); this.w.postMessage('stop'); }
    }
    go(j) {
      this.job = j;
      if (this.lines !== j.want) this.w.postMessage('setoption name MultiPV value ' + (this.lines = j.want));
      this.w.postMessage('position fen ' + j.fen + (j.line && j.line.length ? ' moves ' + j.line.join(' ') : ''));
      this.w.postMessage(`go depth ${j.opts.depth || 30} movetime ${Math.round(j.opts.time || 1000)}`);
    }
    hear(t) {
      const j = this.job; if (!j) return;
      if (t.startsWith('bestmove')) {
        this.job = null;
        if (!j.dropped) {
          const best = t.split(' ')[1];
          j.ok(j.res || { lines: [{ cp: 0, mate: 0, depth: 0, pv: [best] }], depth: 0, nodes: 0, time: 0, legal: j.legal });
        }
        if (this.next) { const n = this.next; this.next = null; this.go(n); }
        return;
      }
      if (j.dropped || !t.startsWith('info ') || / (upper|lower)bound/.test(t)) return;
      const x = / depth (\d+) .*?score (cp|mate) (-?\d+).*? nodes (\d+).*? time (\d+).*? pv (.+)$/.exec(t);
      if (!x) return;
      const k = / multipv (\d+)/.exec(t), i = k ? k[1] - 1 : 0, v = +x[3], mate = x[2] === 'mate' ? v : 0;
      j.now[i] = { cp: mate ? Math.sign(v) * (10000 - Math.abs(v) * 10) : v, mate, depth: +x[1], pv: x[6].trim().split(' ') };
      if (i !== j.want - 1 || j.now.filter(Boolean).length < j.want) return;
      j.res = { lines: j.now.slice(), depth: +x[1], nodes: +x[4], time: +x[5], legal: j.legal };
      if (j.part) j.part(j.res);
    }
    stop() { const w = this.w; this.w = null; for (const j of [this.job, this.next]) if (j && !j.dropped) j.no(new Error('cancelled')); this.job = this.next = null; if (w) w.terminate(); }
  }

  // What the pages use. 'analyse' goes to Stockfish, 'play' to the built-in engine.
  class Runner {
    run(op, fen, line, opts, part) {
      const t = this.t = {}, local = () => (this.local = this.local || new Local()).run(op, fen, line, opts, part);
      if (op === 'play') return local();
      return load().then(ok => {
        if (this.t !== t) throw new Error('cancelled');
        if (!ok || broken) return local();
        return (this.fish = this.fish || new Fish()).run(fen, line, opts, part).catch(e => {
          if (!/^stockfish/.test(e.message)) throw e;
          broken = true; api.name = 'Built-in engine'; console.warn(e.message);
          if (this.t !== t) throw new Error('cancelled');
          return local();
        });
      });
    }
    stop() { this.t = null; if (this.local) this.local.stop(); if (this.fish) this.fish.stop(); }
  }

  // Runs many positions across cores. Returns { done, cancel }.
  function batch(jobs, onEach) {
    const size = clamp((navigator.hardwareConcurrency || 4) - 1, 1, 6);
    const runners = Array.from({ length: Math.min(size, jobs.length) }, () => new Runner());
    const out = new Array(jobs.length); let next = 0, dead = false;
    const work = async r => {
      while (next < jobs.length && !dead) {
        const i = next++, j = jobs[i];
        out[i] = j.skip || await r.run('analyse', j.fen, [], j.opts);
        if (!dead && onEach) onEach(i, out[i]);
      }
    };
    const stop = () => { dead = true; runners.forEach(r => r.stop()); };
    return { done: Promise.all(runners.map(work)).then(() => { stop(); return out; }, e => { stop(); throw e; }), cancel: stop };
  }
  const api = { Runner, batch, load, name: 'Built-in engine' };
  return api;
})();

// Engine scores are for the side to move; the interface always shows White's view.
function whiteView(line, turn) {
  const s = turn ? -1 : 1;
  return { cp: line.cp * s || 0, mate: line.mate * s || 0, depth: line.depth, pv: line.pv };
}
// Winning chances 0-100 from centipawns (logistic fit published by Lichess).
const winPct = cp => 100 / (1 + Math.exp(-0.00368208 * clamp(cp, -1500, 1500)));

/* Continuous analysis of whatever position is on the board. */
class LiveAnalysis {
  constructor(onUpdate) { this.r = new Engine.Runner(); this.cb = onUpdate; this.on = true; }
  look(fen, lines = 3) {
    clearTimeout(this.t); this.fen = fen;
    if (!this.on) return;
    this.t = setTimeout(() => {
      const turn = fen.split(' ')[1] === 'b' ? 1 : 0;
      const push = r => this.fen === fen && this.cb({ fen, depth: r.depth, over: r.over, lines: r.lines.map(l => whiteView(l, turn)) });
      this.r.run('analyse', fen, [], { time: 25000, lines, depth: 40, live: true, full: true }, push).then(push, () => {});
    }, 70);
  }
  stop() { clearTimeout(this.t); this.r.stop(); }
}
