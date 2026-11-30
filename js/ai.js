/*
 * Quarto — intelligence artificielle (plateau 4×4 ou 5×5)
 * -----------------------------------------------------------------------------
 * Une décision de l'IA se fait en deux temps, comme pour un humain :
 *   1. PLACER la pièce reçue (phase 'place')
 *   2. DONNER une pièce à l'adversaire (phase 'give')
 *
 * Trois niveaux :
 *   - facile     : joue un coup gagnant s'il existe, sinon assez aléatoire
 *   - moyen      : gagne si possible, ne donne jamais une pièce gagnante si évitable
 *   - difficile  : recherche minimax (alpha-bêta) en fin de partie, heuristique avant
 */

(function () {
  const { findWinningLine } = window.QuartoCore;

  // Nombre de cases vides à partir duquel le niveau difficile calcule
  // exhaustivement la fin de partie. Le 5×5 a beaucoup plus de pièces
  // disponibles à chaque coup, d'où un seuil plus bas.
  const SEARCH_EMPTIES = { 4: 6, 5: 5 };
  // Garde-fou : au-delà de ce nombre de positions explorées, on abandonne la
  // recherche et on revient à l'heuristique (l'interface ne doit jamais figer).
  const NODE_BUDGET = 400000;

  const emptyCells = (board) => {
    const cells = [];
    for (let i = 0; i < board.length; i++) if (board[i] === null) cells.push(i);
    return cells;
  };

  /** Existe-t-il une case où poser `piece` donne la victoire ? -> index ou -1 */
  function winningCellFor(board, piece, lines, mask) {
    for (const cell of emptyCells(board)) {
      board[cell] = piece;
      const win = findWinningLine(board, lines, mask) !== null;
      board[cell] = null;
      if (win) return cell;
    }
    return -1;
  }

  /** Une pièce est « sûre » à donner si l'adversaire ne peut pas gagner avec. */
  function safePiecesToGive(board, available, lines, mask) {
    const safe = [];
    for (const piece of available) {
      if (winningCellFor(board, piece, lines, mask) === -1) safe.push(piece);
    }
    return safe;
  }

  const randOf = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // --- Placement -------------------------------------------------------------

  function choosePlacement(game) {
    const { board, pieceInHand, lines, mask, aiLevel } = game;

    // Toujours prendre une victoire immédiate.
    const winCell = winningCellFor(board, pieceInHand, lines, mask);
    if (winCell !== -1) return winCell;

    const cells = emptyCells(board);
    if (aiLevel === 'facile') return randOf(cells);

    if (aiLevel === 'difficile' && cells.length <= SEARCH_EMPTIES[game.size]) {
      const best = searchBestMove(game);
      if (best && best.cell !== undefined && best.cell !== null) return best.cell;
    }

    // Heuristique (moyen, ou difficile en début de partie) :
    // préférer une case qui laisse ensuite le plus de pièces « sûres » à donner.
    let bestCells = [];
    let bestScore = -Infinity;
    const remaining = [...game.available];
    for (const cell of cells) {
      board[cell] = pieceInHand;
      const score = safePiecesToGive(board, remaining, lines, mask).length;
      board[cell] = null;
      if (score > bestScore) { bestScore = score; bestCells = [cell]; }
      else if (score === bestScore) bestCells.push(cell);
    }
    return randOf(bestCells);
  }

  // --- Don d'une pièce -------------------------------------------------------

  function chooseGift(game) {
    const { board, lines, mask, aiLevel } = game;
    const available = [...game.available];

    if (aiLevel === 'facile') return randOf(available);

    if (aiLevel === 'difficile' && emptyCells(board).length <= SEARCH_EMPTIES[game.size]) {
      const best = searchBestMove(game);
      if (best && best.gift !== undefined && best.gift !== null) return best.gift;
    }

    const safe = safePiecesToGive(board, available, lines, mask);
    if (safe.length > 0) return randOf(safe);
    return randOf(available); // aucune pièce sûre : on est probablement perdant
  }

  // --- Recherche minimax (négamax + alpha-bêta) ------------------------------
  // État évalué du point de vue du joueur qui doit AGIR.
  // Score : +1 si le joueur courant finit par gagner, -1 s'il perd, 0 nul.

  const BUDGET_EXCEEDED = {};

  function negamax(state, alpha, beta) {
    if (++state.nodes > NODE_BUDGET) throw BUDGET_EXCEEDED;
    const { board, lines, mask } = state;

    // Phase 'place' : le joueur courant pose la pièce en main.
    if (state.phase === 'place') {
      const cells = emptyCells(board);
      // Essayer d'abord une victoire immédiate.
      for (const cell of cells) {
        board[cell] = state.pieceInHand;
        const win = findWinningLine(board, lines, mask) !== null;
        board[cell] = null;
        if (win) return { score: 1, cell };
      }
      // Dernière case et pas de victoire : plateau plein -> nul.
      if (cells.length === 1) return { score: 0, cell: cells[0] };

      let best = -Infinity;
      let bestMove = null;
      for (const cell of cells) {
        const saved = state.pieceInHand;
        board[cell] = saved;
        state.pieceInHand = null;
        state.phase = 'give';
        const score = negamax(state, alpha, beta).score; // même joueur -> pas de négation
        state.phase = 'place';
        state.pieceInHand = saved;
        board[cell] = null;
        if (score > best) { best = score; bestMove = { cell }; }
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return { score: best, ...bestMove };
    }

    // Phase 'give' : le joueur courant donne une pièce, l'adversaire agit.
    // On itère sur une COPIE : muter le Set pendant un for...of le ferait
    // re-visiter indéfiniment les mêmes pièces.
    let best = -Infinity;
    let bestMove = null;
    const pieces = [...state.available];
    for (const piece of pieces) {
      state.available.delete(piece);
      state.pieceInHand = piece;
      state.phase = 'place';
      const score = -negamax(state, -beta, -alpha).score; // l'adversaire joue -> négation
      state.phase = 'give';
      state.pieceInHand = null;
      state.available.add(piece);
      if (score > best) { best = score; bestMove = { gift: piece }; }
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    if (bestMove === null) return { score: 0 };
    return { score: best, ...bestMove };
  }

  /** Meilleur coup par recherche exhaustive, ou null si le budget est dépassé. */
  function searchBestMove(game) {
    const state = {
      board: game.board.slice(),
      available: new Set(game.available),
      phase: game.phase,
      pieceInHand: game.pieceInHand,
      lines: game.lines,
      mask: game.mask,
      nodes: 0,
    };
    try {
      return negamax(state, -Infinity, Infinity);
    } catch (e) {
      if (e === BUDGET_EXCEEDED) return null;
      throw e;
    }
  }

  window.QuartoAI = { choosePlacement, chooseGift };
})();
