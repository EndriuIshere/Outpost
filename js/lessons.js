/* Lessons and endgame drills. A step with `play` waits for one of those moves. */
const LESSONS = [
  { id: 'moves', group: 'First steps', title: 'How the pieces move', steps: [
    { fen: '4k3/8/8/8/3R4/8/8/4K3 w - - 0 1', text: 'A rook slides any distance along a rank or a file. Move it all the way up to d8 and give check.', play: ['Rd8+'], soft: 1 },
    { fen: '4k3/8/8/3p4/8/1B6/8/4K3 w - - 0 1', text: 'A bishop slides along diagonals and never leaves its colour. Take the pawn on d5.', play: ['Bxd5'], soft: 1 },
    { fen: '4k3/8/2p5/8/3N4/8/8/4K3 w - - 0 1', text: 'A knight moves in an L: two squares one way, one square to the side. It is the only piece that jumps. Take the pawn on c6.', play: ['Nxc6'], soft: 1 },
    { fen: '4k3/8/8/7p/8/8/8/3QK3 w - - 0 1', text: 'The queen combines rook and bishop. Take the pawn on h5 with check.', play: ['Qxh5+'] },
    { fen: '4k3/8/8/8/3p4/4P3/8/4K3 w - - 0 1', text: 'Pawns walk straight ahead but capture diagonally. Take the pawn on d4.', play: ['exd4'] }] },
  { id: 'ending', group: 'First steps', title: 'Check, mate and stalemate', steps: [
    { fen: '6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1', text: 'Checkmate is a check with no escape. The black king is shut in by its own pawns. Finish the game.', play: ['Re8#'] },
    { fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', text: 'With a queen, bring your king close and mate next to it. There is one mate here.', play: ['Qg7#'] },
    { fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', text: 'Careful: Qf7 would leave Black with no legal move and no check. That is stalemate, a draw. Give mate instead.', play: ['Qf8#'] }] },
  { id: 'special', group: 'First steps', title: 'Castling, promotion, en passant', steps: [
    { fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 8', text: 'Castling moves king and rook together. Neither may have moved, and the king may not pass through check. Castle on the short side: move the king two squares toward the rook.', play: ['O-O'], soft: 1 },
    { fen: '8/3P2k1/8/8/8/8/8/4K3 w - - 0 1', text: 'A pawn that reaches the far end becomes any piece except a king. Promote to a queen.', play: ['d8=Q'] },
    { fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', text: 'Black just pushed the pawn two squares, right past yours. For one move only you can take it as if it had moved one square. That is en passant.', play: ['exd6'] }] },
  { id: 'value', group: 'First steps', title: 'What pieces are worth', steps: [
    { fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', text: 'A rough guide: pawn 1, knight 3, bishop 3, rook 5, queen 9. Add up both sides before you trade. The king has no price, because losing it ends the game.' },
    { fen: '3rk3/8/8/6B1/8/8/8/4K3 w - - 0 1', text: 'Your bishop attacks a rook. The king will take back, but you gain 5 and give 3. Take it.', play: ['Bxd8'] },
    { fen: '4k3/3q4/8/8/8/3Q4/8/3RK3 w - - 0 1', text: 'The queens face each other, but your rook backs yours up. If you take, the king cannot take back.', play: ['Qxd7+'] }] },
  { id: 'fork', group: 'Tactics', title: 'Forks', steps: [
    { fen: '2q1k3/8/8/8/2N5/8/8/4K3 w - - 0 1', text: 'A fork attacks two things with one piece. Knights are best at it because nothing they fork can hit back. Find the square that attacks king and queen.', play: ['Nd6+'], hint: 'Look for a square a knight’s move away from both e8 and c8.' },
    { fen: '4k3/8/8/2r1b3/8/3P4/8/4K3 w - - 0 1', text: 'Even a pawn can fork. Push it so it attacks two pieces.', play: ['d4'] },
    { fen: '6k1/5pp1/7p/8/1r6/8/3Q4/6K1 w - - 0 1', text: 'Not every win needs a fork. Look for the free piece before the clever move.', play: ['Qxb4'] }] },
  { id: 'pin', group: 'Tactics', title: 'Pins', steps: [
    { fen: '4k3/8/8/4n3/8/8/8/R5K1 w - - 0 1', text: 'A pinned piece cannot move because something more valuable stands behind it. Pin the knight against the king.', play: ['Re1'] },
    { fen: '4k3/8/3p4/4n3/8/5P2/8/4R1K1 w - - 0 1', text: 'A pinned piece makes an easy target. Attack it with something cheap.', play: ['f4'] },
    { fen: '3qk3/8/5n2/6B1/8/8/8/3QK3 w - - 0 1', text: 'This pin is against the queen, so the knight may legally move, but it would cost Black a queen. Take what is on offer right now.', play: ['Qxd8+', 'Bxf6'], soft: 1 }] },
  { id: 'skewer', group: 'Tactics', title: 'Skewers', steps: [
    { fen: '3q4/8/8/3k4/8/8/8/R5K1 w - - 0 1', text: 'A skewer is a pin turned around: the valuable piece is in front and has to step aside. Check the king so the queen falls.', play: ['Rd1+'] },
    { fen: '7q/8/8/4k3/8/8/8/2B3K1 w - - 0 1', text: 'Bishops skewer along diagonals. Find the check that wins the queen in the corner.', play: ['Bb2+'] }] },
  { id: 'discover', group: 'Tactics', title: 'Discovered attacks', steps: [
    { fen: '4k3/8/8/8/q3N3/8/8/4R1K1 w - - 0 1', text: 'When a piece steps off a line, the piece behind it attacks. Move the knight so the rook gives check while the knight hits the queen.', play: ['Nc5+', 'Nc3+'], hint: 'The knight needs a square that attacks a4.' },
    { fen: '6k1/5ppp/8/8/3q4/3B4/5PPP/3R2K1 w - - 0 1', text: 'Your rook looks at the queen through your own bishop. Move the bishop with check, so Black has no time to save her.', play: ['Bxh7+'] }] },
  { id: 'back', group: 'Tactics', title: 'The back rank', steps: [
    { fen: '3r2k1/5ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1', text: 'A king behind its own pawns can be mated on the last rank. You have two rooks on the file against one. Begin.', play: ['Rxd8#'] },
    { fen: '2r3k1/5ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1', text: 'The rook on c8 guards the back rank and nothing guards it. What do you play?', play: ['Rxc8#'] },
    { fen: '3r2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1', text: 'Now you are the one in danger: Black threatens mate on d1. Give your king some air.', play: ['g3', 'g4', 'h3', 'h4', 'f3', 'f4', 'Kf1'], soft: 1 }] },
  { id: 'guard', group: 'Tactics', title: 'Remove the defender', steps: [
    { fen: '6k1/5ppp/5n2/3b2B1/8/8/5PPP/3R2K1 w - - 0 1', text: 'The bishop on d5 looks safe because the knight protects it. Deal with the knight first.', play: ['Bxf6'], then: [{ reply: 'gxf6', play: ['Rxd5'], text: 'The guard is gone. Collect the bishop.' }] }] },
  { id: 'smother', group: 'Tactics', title: 'Smothered mate', steps: [
    { fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', text: 'A king boxed in by its own pieces can be mated by a lone knight. One move.', play: ['Nf7#'] },
    { fen: 'r5rk/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', text: 'Sometimes you must force the box. Give up the queen where the rook has to take, then finish with the knight.', play: ['Qxg8+'], then: [{ reply: 'Rxg8', play: ['Nf7#'], text: 'The rook had to take, and now the king has no air.' }] }] },
  { id: 'opening', group: 'Strategy', title: 'Opening principles', steps: [
    { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', text: 'Three jobs in the opening: take space in the centre, bring out your pieces, get the king safe. Start with a central pawn.', play: ['e4', 'd4'], soft: 1 },
    { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Develop a knight, and make it attack something so Black has to respond.', play: ['Nf3'], soft: 1 },
    { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', text: 'Now a bishop. Put it on an active square and clear the way to castle.', play: ['Bc4', 'Bb5'], soft: 1 },
    { fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5', text: 'The kingside is clear. Finish the job.', play: ['O-O'], soft: 1 }] },
  { id: 'files', group: 'Strategy', title: 'Rooks belong on open files', steps: [
    { fen: '6k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1', text: 'A file with no pawns is open. A rook there reaches deep into the other side, and here Black has not made room for the king. Put yours on one.', play: ['Re1', 'Rc1', 'Rd1'], soft: 1 },
    { fen: '5rk1/pp3ppp/8/8/8/8/PP3PPP/2R3K1 w - - 0 1', text: 'The seventh rank is where pawns start, so a rook there attacks them from the side. Go there.', play: ['Rc7'], soft: 1 }] },
  { id: 'passed', group: 'Strategy', title: 'Passed pawns', steps: [
    { fen: '8/8/8/P6k/8/8/8/6K1 w - - 0 1', text: 'Draw a square from the pawn to its queening rank. If the enemy king cannot step into it, the pawn wins the race alone. Run.', play: ['a6'] },
    { fen: '8/ppp5/8/PPP5/7k/8/8/6K1 w - - 0 1', text: 'Three against three looks blocked, but White can break through by giving up two pawns. Start in the middle.', play: ['b6'], then: [{ reply: 'axb6', play: ['c6'], text: 'Give another one. Every capture opens a lane.' }, { reply: 'bxc6', play: ['a6'], text: 'Now nobody can stop the a-pawn.' }] }] },
  { id: 'outpost', group: 'Strategy', title: 'Outposts', steps: [
    { fen: 'r4rk1/pp3ppp/3p4/2p1p3/2P1P3/2N5/PP3PPP/R4RK1 w - - 0 1', text: 'An outpost is a square no enemy pawn can ever attack. Black’s c and e pawns have already gone past one. Put your knight there.', play: ['Nd5'], soft: 1 }] },
  { id: 'opposition', group: 'Endgames', title: 'The opposition', steps: [
    { fen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', text: 'Two kings facing each other with one square between them: whoever does not have to move holds the opposition. Lead with the king, not the pawn.', play: ['Ke6'] },
    { fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', text: 'With the king on the sixth rank in front of its pawn, White wins no matter who moves. Step to either side.', play: ['Kd6', 'Kf6'] },
    { fen: '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', text: 'Now you defend. Only one square keeps the draw: face the white king directly.', play: ['Ke7'], hint: 'Take the opposition.' }] },
  { id: 'rookend', group: 'Endgames', title: 'Building a bridge', steps: [
    { fen: '3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1', text: 'This is the Lucena position, the most useful win in rook endings. The king must come out, but checks will follow. Prepare a shield on the fourth rank.', play: ['Rf4'], soft: 1, hint: 'The rook goes to the fourth rank.' },
    { fen: '4k3/7R/8/3KP3/8/r7/8/8 b - - 0 1', text: 'And this is how to defend: Philidor’s method. Keep your rook on the sixth rank so the white king cannot come forward.', play: ['Ra6'], soft: 1, hint: 'Stop Kd6.' }] },
];
const DRILLS = [
  { id: 'kq', title: 'King and queen', goal: 'win', you: 'w', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', tip: 'Box the king in with the queen a knight’s move away, then bring your king.' },
  { id: 'kr', title: 'King and rook', goal: 'win', you: 'w', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', tip: 'Cut the king off with the rook. Take the opposition, then check from the side.' },
  { id: 'kbb', title: 'Two bishops', goal: 'win', you: 'w', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', tip: 'Side by side the bishops build a wall. Walk it, and your king, toward a corner.' },
  { id: 'kbn', title: 'Bishop and knight', goal: 'win', you: 'w', fen: '8/8/8/4k3/8/8/8/2B1K1N1 w - - 0 1', tip: 'The hardest basic mate. It only works in a corner of the bishop’s colour.' },
  { id: 'kpw', title: 'King and pawn, winning', goal: 'win', you: 'w', fen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', tip: 'King first, pawn second. Reach the sixth rank ahead of the pawn.' },
  { id: 'kpd', title: 'King and pawn, holding', goal: 'draw', you: 'b', fen: '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', tip: 'Keep the opposition. When you must retreat, go straight back.' },
  { id: 'lucena', title: 'Lucena position', goal: 'win', you: 'w', fen: '3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1', tip: 'Rook to the fourth rank, king out, then block the checks with the rook.' },
  { id: 'philidor', title: 'Philidor position', goal: 'draw', you: 'b', fen: '4k3/7R/8/3KP3/8/r7/8/8 b - - 0 1', tip: 'Hold the sixth rank. When the pawn steps onto it, check from behind.' },
];
