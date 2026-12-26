/* Opening names and main lines: ECO | name | moves. */
const OPENING_LINES = `
A00|Van 't Kruijs Opening|e3
A00|Grob Opening|g4
A00|Polish Opening|b4
A00|Hungarian Opening|g3
A01|Larsen's Opening|b3
A01|Larsen's Opening, Modern|b3 e5 Bb2 Nc6 e3
A02|Bird Opening|f4
A02|Bird Opening, From's Gambit|f4 e5
A03|Bird Opening, Dutch Variation|f4 d5 Nf3 Nf6 e3
A04|Réti Opening|Nf3
A05|Réti Opening|Nf3 Nf6
A06|Réti Opening|Nf3 d5
A07|King's Indian Attack|Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5 e4
A09|Réti Gambit|Nf3 d5 c4
A10|English Opening|c4
A13|English Opening, Agincourt Defence|c4 e6
A15|English Opening, Anglo-Indian Defence|c4 Nf6
A20|English Opening, King's English|c4 e5
A25|English Opening, Closed System|c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6
A29|English Opening, Four Knights|c4 e5 Nc3 Nf6 Nf3 Nc6 g3
A30|English Opening, Symmetrical|c4 c5
A34|English Opening, Symmetrical|c4 c5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2
A40|Queen's Pawn Game|d4
A40|Englund Gambit|d4 e5
A41|Rat Defence|d4 d6
A43|Old Benoni|d4 c5
A45|Indian Defence|d4 Nf6
A45|Trompowsky Attack|d4 Nf6 Bg5
A46|London System|d4 Nf6 Nf3 e6 Bf4 c5 e3
A46|Torre Attack|d4 Nf6 Nf3 e6 Bg5
A48|London System, vs King's Indian|d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O Be2 d6 h3
A51|Budapest Gambit|d4 Nf6 c4 e5
A52|Budapest Gambit, Adler Variation|d4 Nf6 c4 e5 dxe5 Ng4 Nf3
A53|Old Indian Defence|d4 Nf6 c4 d6
A57|Benko Gambit|d4 Nf6 c4 c5 d5 b5
A58|Benko Gambit Accepted|d4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 Bxa6 Nc3 d6
A60|Modern Benoni|d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6
A70|Modern Benoni, Classical|d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 Be2 O-O O-O Re8
A80|Dutch Defence|d4 f5
A83|Dutch Defence, Staunton Gambit|d4 f5 e4
A87|Dutch Defence, Leningrad|d4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3
A90|Dutch Defence, Classical|d4 f5 c4 Nf6 g3 e6 Bg2 Be7 Nf3 O-O O-O d6
A92|Dutch Defence, Stonewall|d4 f5 c4 Nf6 g3 e6 Bg2 Be7 Nf3 O-O O-O d5
B00|King's Pawn Game|e4
B00|Nimzowitsch Defence|e4 Nc6
B00|Owen's Defence|e4 b6
B01|Scandinavian Defence|e4 d5
B01|Scandinavian Defence, Mieses-Kotroc|e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5
B01|Scandinavian Defence, Modern|e4 d5 exd5 Nf6 d4 Nxd5
B02|Alekhine's Defence|e4 Nf6
B04|Alekhine's Defence, Modern|e4 Nf6 e5 Nd5 d4 d6 Nf3
B03|Alekhine's Defence, Four Pawns|e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4
B06|Modern Defence|e4 g6 d4 Bg7
B07|Pirc Defence|e4 d6 d4 Nf6 Nc3 g6
B08|Pirc Defence, Classical|e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O
B09|Pirc Defence, Austrian Attack|e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3
B10|Caro-Kann Defence|e4 c6
B12|Caro-Kann Defence, Advance|e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5
B13|Caro-Kann Defence, Exchange|e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3
B14|Caro-Kann Defence, Panov Attack|e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3
B15|Caro-Kann Defence, Main Line|e4 c6 d4 d5 Nc3 dxe4 Nxe4
B17|Caro-Kann Defence, Karpov|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7
B18|Caro-Kann Defence, Classical|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7
B20|Sicilian Defence|e4 c5
B21|Sicilian Defence, Smith-Morra Gambit|e4 c5 d4 cxd4 c3 dxc3 Nxc3
B22|Sicilian Defence, Alapin|e4 c5 c3
B22|Sicilian Defence, Alapin, Barmen|e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3
B23|Sicilian Defence, Closed|e4 c5 Nc3
B25|Sicilian Defence, Closed Main Line|e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6
B27|Sicilian Defence|e4 c5 Nf3
B30|Sicilian Defence, Old Sicilian|e4 c5 Nf3 Nc6
B30|Sicilian Defence, Rossolimo|e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7
B33|Sicilian Defence, Sveshnikov|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5
B34|Sicilian Defence, Accelerated Dragon|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6
B40|Sicilian Defence, French Variation|e4 c5 Nf3 e6
B41|Sicilian Defence, Kan|e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6
B45|Sicilian Defence, Taimanov|e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7
B50|Sicilian Defence|e4 c5 Nf3 d6
B51|Sicilian Defence, Moscow|e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7
B54|Sicilian Defence, Open|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3
B56|Sicilian Defence, Classical|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6
B70|Sicilian Defence, Dragon|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6
B76|Sicilian Defence, Dragon, Yugoslav Attack|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6
B80|Sicilian Defence, Scheveningen|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6
B90|Sicilian Defence, Najdorf|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
B90|Sicilian Defence, Najdorf, English Attack|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3
B92|Sicilian Defence, Najdorf, Opocensky|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7
B94|Sicilian Defence, Najdorf, Main Line|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3
C00|French Defence|e4 e6
C01|French Defence, Exchange|e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3
C02|French Defence, Advance|e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6
C03|French Defence, Tarrasch|e4 e6 d4 d5 Nd2
C05|French Defence, Tarrasch, Closed|e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6
C10|French Defence, Rubinstein|e4 e6 d4 d5 Nc3 dxe4 Nxe4
C11|French Defence, Classical|e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7
C11|French Defence, Steinitz|e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6
C15|French Defence, Winawer|e4 e6 d4 d5 Nc3 Bb4
C18|French Defence, Winawer, Main Line|e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7
C20|Open Game|e4 e5
C20|Wayward Queen Attack|e4 e5 Qh5
C21|Danish Gambit|e4 e5 d4 exd4 c3 dxc3 Bc4
C22|Centre Game|e4 e5 d4 exd4 Qxd4 Nc6 Qe3
C23|Bishop's Opening|e4 e5 Bc4
C24|Bishop's Opening, Berlin|e4 e5 Bc4 Nf6 d3
C25|Vienna Game|e4 e5 Nc3
C29|Vienna Gambit|e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4
C30|King's Gambit|e4 e5 f4
C31|King's Gambit Declined, Falkbeer|e4 e5 f4 d5
C33|King's Gambit Accepted|e4 e5 f4 exf4
C37|King's Gambit Accepted, King's Knight|e4 e5 f4 exf4 Nf3 g5
C40|King's Knight Opening|e4 e5 Nf3
C40|Latvian Gambit|e4 e5 Nf3 f5
C41|Philidor Defence|e4 e5 Nf3 d6
C41|Philidor Defence, Hanham|e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7
C42|Petrov's Defence|e4 e5 Nf3 Nf6
C42|Petrov's Defence, Classical|e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3
C44|Ponziani Opening|e4 e5 Nf3 Nc6 c3
C44|Scotch Gambit|e4 e5 Nf3 Nc6 d4 exd4 Bc4
C45|Scotch Game|e4 e5 Nf3 Nc6 d4
C45|Scotch Game, Classical|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3
C45|Scotch Game, Mieses|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5
C46|Three Knights Opening|e4 e5 Nf3 Nc6 Nc3
C47|Four Knights Game|e4 e5 Nf3 Nc6 Nc3 Nf6
C48|Four Knights Game, Spanish|e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5
C50|Italian Game|e4 e5 Nf3 Nc6 Bc4
C50|Italian Game, Giuoco Piano|e4 e5 Nf3 Nc6 Bc4 Bc5
C50|Italian Game, Giuoco Pianissimo|e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 O-O d6 c3
C51|Evans Gambit|e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4
C54|Italian Game, Classical|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+
C55|Italian Game, Two Knights|e4 e5 Nf3 Nc6 Bc4 Nf6
C55|Italian Game, Two Knights, Modern|e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O
C57|Italian Game, Two Knights, Knight Attack|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5
C57|Italian Game, Fried Liver Attack|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7
C58|Italian Game, Two Knights, Polerio|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6
C60|Ruy Lopez|e4 e5 Nf3 Nc6 Bb5
C62|Ruy Lopez, Steinitz Defence|e4 e5 Nf3 Nc6 Bb5 d6
C63|Ruy Lopez, Schliemann Defence|e4 e5 Nf3 Nc6 Bb5 f5
C65|Ruy Lopez, Berlin Defence|e4 e5 Nf3 Nc6 Bb5 Nf6
C67|Ruy Lopez, Berlin Endgame|e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8
C68|Ruy Lopez, Exchange|e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6
C70|Ruy Lopez, Morphy Defence|e4 e5 Nf3 Nc6 Bb5 a6 Ba4
C80|Ruy Lopez, Open|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5
C84|Ruy Lopez, Closed|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7
C89|Ruy Lopez, Marshall Attack|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5
C92|Ruy Lopez, Closed Main Line|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3
D00|Queen's Pawn Game|d4 d5
D00|Blackmar-Diemer Gambit|d4 d5 e4 dxe4 Nc3
D00|London System|d4 d5 Bf4
D02|London System|d4 d5 Nf3 Nf6 Bf4 c5 e3 Nc6 c3
D00|Stonewall Attack|d4 d5 e3 Nf6 Bd3 e6 f4
D01|Richter-Veresov Attack|d4 d5 Nc3 Nf6 Bg5
D05|Colle System|d4 d5 Nf3 Nf6 e3 e6 Bd3
D06|Queen's Gambit|d4 d5 c4
D07|Chigorin Defence|d4 d5 c4 Nc6
D08|Albin Countergambit|d4 d5 c4 e5
D10|Slav Defence|d4 d5 c4 c6
D13|Slav Defence, Exchange|d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6
D17|Slav Defence, Czech|d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5
D20|Queen's Gambit Accepted|d4 d5 c4 dxc4
D27|Queen's Gambit Accepted, Classical|d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6
D30|Queen's Gambit Declined|d4 d5 c4 e6
D32|Tarrasch Defence|d4 d5 c4 e6 Nc3 c5
D35|Queen's Gambit Declined, Exchange|d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3
D37|Queen's Gambit Declined, Three Knights|d4 d5 c4 e6 Nc3 Nf6 Nf3
D43|Semi-Slav Defence|d4 d5 c4 e6 Nc3 Nf6 Nf3 c6
D45|Semi-Slav Defence, Meran|d4 d5 c4 e6 Nc3 Nf6 Nf3 c6 e3 Nbd7 Bd3 dxc4 Bxc4 b5
D53|Queen's Gambit Declined, Orthodox|d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7
D70|Neo-Grünfeld Defence|d4 Nf6 c4 g6 f3 d5
D80|Grünfeld Defence|d4 Nf6 c4 g6 Nc3 d5
D85|Grünfeld Defence, Exchange|d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7
D90|Grünfeld Defence, Three Knights|d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7
E00|Catalan Opening|d4 Nf6 c4 e6 g3
E04|Catalan Opening, Open|d4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3
E06|Catalan Opening, Closed|d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O
E11|Bogo-Indian Defence|d4 Nf6 c4 e6 Nf3 Bb4+
E12|Queen's Indian Defence|d4 Nf6 c4 e6 Nf3 b6
E15|Queen's Indian Defence, Fianchetto|d4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3
E20|Nimzo-Indian Defence|d4 Nf6 c4 e6 Nc3 Bb4
E32|Nimzo-Indian Defence, Classical|d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3
E46|Nimzo-Indian Defence, Rubinstein|d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3
E60|King's Indian Defence|d4 Nf6 c4 g6
E70|King's Indian Defence, Normal|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6
E76|King's Indian Defence, Four Pawns|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4
E81|King's Indian Defence, Sämisch|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O
E92|King's Indian Defence, Classical|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5
E97|King's Indian Defence, Mar del Plata|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7
`.trim().split('\n').map(l => { const [eco, name, moves] = l.split('|'); return { eco, name, moves: moves.split(' ') }; });
