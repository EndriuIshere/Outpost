/* The bird that talks you through a review: a speech bubble, a perch and a
 * character. What a move does comes from Coach.explain; this adds the voice. */
'use strict';
// Per bird: greeting, approving, disapproving, amazed.
const VOICES = {
  pip: L(['Hello! I spent the morning reading the rules.', 'Even I understood that one.', 'I do this one all the time.', 'Wait, is that allowed?'], ['Ciao! Stamattina ho ripassato le regole.', 'Questa l’ho capita perfino io.', 'Questa la faccio sempre anch’io.', 'Un momento, ma si può fare?']),
  dot: L(['Quick, before I get distracted.', 'Yes! Is it queen time yet?', 'Oops. Shall we pretend nobody saw?', 'I nearly fell off the wire!'], ['Svelti, prima che mi distragga.', 'Sì! È già l’ora della donna?', 'Ops. Facciamo finta di niente?', 'Per poco non cado dal filo!']),
  bramble: L(['Let us go slowly and count the defenders.', 'Solid. I feel safe here.', 'That makes me want to hide in a hedge.', 'Brave. I would never have dared.'], ['Andiamo con calma e contiamo i difensori.', 'Solida. Qui mi sento al sicuro.', 'Mi viene voglia di nascondermi nella siepe.', 'Che coraggio. Io non avrei mai osato.']),
  mags: L(['Show me the shiny moves.', 'Ooh, I am keeping that one.', 'No sparkle in that one at all.', 'Now that glitters!'], ['Fammi vedere le mosse che luccicano.', 'Oh, questa me la tengo.', 'Questa non luccicava per niente.', 'Questa sì che luccica!']),
  puck: L(['Deep breath. In we dive.', 'Clean entry, no splash.', 'Belly flop.', 'What a dive!'], ['Un bel respiro e ci tuffiamo.', 'Tuffo pulito, neanche uno schizzo.', 'Che panciata.', 'Che tuffo!']),
  juno: L(['I already have opinions.', 'Fine, I have nothing to complain about.', 'I was just about to shout.', 'I take back everything I said!'], ['Ho già qualche opinione.', 'Va bene, non ho niente da ridire.', 'Stavo giusto per gridare.', 'Ritiro tutto quello che ho detto!']),
  cato: L(['I remember every move. Let us see.', 'Noted. I will be using that.', 'I will remember this one too.', 'I did not see that coming, and I see most things.'], ['Io mi ricordo ogni mossa. Vediamo.', 'Me la segno. La userò.', 'Mi ricorderò anche di questa.', 'Non l’avevo vista arrivare, e di solito le vedo.']),
  ingrid: L(['No hurry. The game will wait for us.', 'Patience pays.', 'A little more patience would have helped.', 'Worth standing still for.'], ['Nessuna fretta. La partita ci aspetta.', 'La pazienza paga.', 'Ci voleva un po’ più di pazienza.', 'Valeva la pena restare immobili.']),
  otis: L(['Settle in. We will take it one move at a time.', 'Sensible. I approve.', 'Hoo. Let us look at that again.', 'I have seen many nights and few moves like that.'], ['Mettiamoci comodi. La guardiamo una mossa alla volta.', 'Sensata. Approvo.', 'Uh-uh. Questa guardiamola meglio.', 'Ho visto tante notti, ma poche mosse così.']),
  vesper: L(['Quietly now. The position is speaking.', 'Not a sound, and yet it works.', 'I heard that one fall.', 'Suddenly the night is bright.'], ['Piano, adesso. La posizione sta parlando.', 'Nessun rumore, eppure funziona.', 'Questa l’ho sentita cadere.', 'All’improvviso si è fatto giorno.']),
  corvin: L(['A rook explaining rooks. Go on, laugh.', 'Straight as an open file.', 'Caw. We do not do that.', 'I tip my feathers.'], ['Un corvo che spiega le torri. In inglese fa ridere.', 'Dritta come una colonna aperta.', 'Cra. Questo non si fa.', 'Tanto di piume.']),
  sable: L(['I have already seen the whole game.', 'Correct.', 'No.', 'Acceptable. Very acceptable.'], ['Ho già visto tutta la partita.', 'Esatta.', 'No.', 'Accettabile. Molto accettabile.']),
};
// Shared lines: "me" is the player being coached, "foe" the opponent, "any" is used when it is somebody else's game.
const LINES = {
  me: {
    best: L(['That is exactly it.', 'I would have played it too.', 'Keep going like this.'], ['È proprio questa.', 'L’avrei giocata anch’io.', 'Continua così.']),
    great: L(['You found the only way through.'], ['Hai trovato l’unica strada.']),
    brilliant: L(['Not many players find this.'], ['La trovano in pochi.']),
    inaccuracy: L(['Almost.', 'There was a little more here.'], ['Ci siamo quasi.', 'Qui c’era qualcosa in più.']),
    mistake: L(['This one hurts a bit.', 'Worth a second look.'], ['Questa fa un po’ male.', 'Vale la pena rivederla.']),
    miss: L(['Your opponent slipped, and it went unpunished.'], ['L’avversario aveva sbagliato, ma l’ha passata liscia.']),
    blunder: L(['It happens to everyone.', 'Here is where it went wrong.'], ['Succede a tutti.', 'Qui è andata storta.']),
  },
  foe: {
    best: L(['Well answered.', 'Annoying, but correct.', 'Your opponent knows what to do here.'], ['Ben risposto.', 'Fastidiosa, ma giusta.', 'L’avversario qui sa cosa fare.']),
    inaccuracy: L(['A small gift.', 'Your opponent wavers.'], ['Un piccolo regalo.', 'L’avversario tentenna.']),
    mistake: L(['Here is your chance.', 'A door opens for you.'], ['Ecco la tua occasione.', 'Per te si apre uno spiraglio.']),
    miss: L(['You got away with one.'], ['Te la sei cavata.']),
    blunder: L(['A big gift. Did you see it?', 'This is the moment to strike.'], ['Un gran regalo. L’avevi visto?', 'È il momento di colpire.']),
  },
  any: {
    best: L(['That is exactly it.', 'Hard to argue with.'], ['È proprio questa.', 'Difficile dire di no.']),
    inaccuracy: L(['Almost.', 'There was a little more here.'], ['Ci siamo quasi.', 'Qui c’era qualcosa in più.']),
    mistake: L(['This one hurts a bit.', 'Worth a second look.'], ['Questa fa un po’ male.', 'Vale la pena rivederla.']),
    miss: L(['The other side slipped, and it went unpunished.'], ['L’altro aveva sbagliato, ma l’ha passata liscia.']),
    blunder: L(['Here is where it went wrong.'], ['Qui è andata storta.']),
  },
};
const HEADLINES = {
  brilliant: L('is brilliant!', 'è geniale!'), great: L('is a great find!', 'è una gran trovata!'), best: L('is the best move', 'è la mossa migliore'), strong: L('is a strong move', 'è una mossa forte'), good: L('is a good move', 'è una buona mossa'), book: L('is book', 'è teoria'), forced: L('was forced', 'era obbligata'),
  inaccuracy: L('is an inaccuracy', 'è un’imprecisione'), mistake: L('is a mistake', 'è un errore'), miss: L('misses a chance', 'spreca un’occasione'), blunder: L('is a blunder', 'è un errore grave'),
};
const BAD = ['inaccuracy', 'mistake', 'miss', 'blunder'];

class Guide {
  constructor() {
    this.bubble = h('div.bubble', { 'aria-live': 'polite' });
    this.bird = h('button.birdie', { title: L('Change coach', 'Cambia coach'), onclick: () => this.pick() });
    this.name = h('span.who'); this.acts = h('div.acts'); this.slot = h('div.slot', this.name);
    this.el = h('div.guide', this.bubble, h('div.perch', this.bird, this.slot, this.acts));
    this.set(botById(Settings.coach) || botById('otis'));
  }
  set(b) { this.b = b; this.bird.innerHTML = birdSvg(b, true); this.bird.setAttribute('aria-label', b.name + '. ' + L('Change coach', 'Cambia coach')); fill(this.name, b.name); }
  get hello() { return VOICES[this.b.id][0]; }

  // One remark per move, worked out in order so that lines rotate instead of repeating.
  script(cls, sideOf, you) {
    const [, good, bad, wow] = VOICES[this.b.id], seen = {};
    return cls.map((c, i) => {
      if (!i || !c) return '';
      const who = !you ? 'any' : sideOf(i) === you ? 'me' : 'foe', shared = LINES[who][c] || [], k = who + c, n = seen[k] = (seen[k] ?? -1) + 1;
      const pool = c === 'brilliant' || c === 'great' ? [wow, ...shared] : c === 'best' && who !== 'foe' ? [good, ...shared] : (c === 'mistake' || c === 'blunder') && who !== 'foe' ? [bad, ...shared] : shared;
      return n < pool.length ? pool[n] : BAD.includes(c) || n % 3 === 0 ? pool[n % pool.length] || '' : '';
    });
  }
  say({ icon: k, title, score, track, text, more, mood = 'calm', acts = [] }) {
    fill(this.bubble, h('h3', k ? h('span', { svg: classIcon(k) }) : null, h('span', title), track || null, score ? h('b', score) : null), h('p', text), more ? h('p.why', more) : null);
    this.bubble.scrollTop = 0; fill(this.acts, acts); this.react(mood);
  }
  react(mood) {
    this.bird.dataset.mood = mood;
    const svg = this.bird.firstElementChild; if (!svg.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const hop = y => ({ transform: `translateY(${y}px)` }), nod = d => ({ transform: `rotate(${d}deg)` });
    if (mood === 'wow') svg.animate([hop(0), hop(-13), hop(0), hop(-7), hop(0)], { duration: 520, easing: 'ease-out' });
    else if (mood !== 'sad') svg.querySelector('.bh').animate([nod(0), nod(mood === 'happy' ? 9 : 4), nod(0)], { duration: 260, easing: 'ease-out' });
  }
  pick() {
    const d = dialog(L('Who should talk you through it?', 'Chi ti accompagna nella revisione?'), h('div.flock.pickcoach', BOTS.map(b => h('button', { 'aria-pressed': String(b === this.b), onclick: () => { Settings.coach = b.id; this.set(b); d.close(); if (this.onchange) this.onchange(); } }, avatar(b), h('strong', b.name)))), [{ label: 'Close' }]);
  }
}
