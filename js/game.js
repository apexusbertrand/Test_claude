/*
 * Quarto — moteur de jeu (plateau 4×4 ou 5×5)
 * -----------------------------------------------------------------------------
 * Chaque pièce est codée sur N bits (N = taille du plateau), un bit par
 * caractéristique :
 *   bit 0 (1)   : couleur      0 = claire     / 1 = foncée
 *   bit 1 (2)   : hauteur      0 = petite     / 1 = grande
 *   bit 2 (4)   : forme        0 = ronde      / 1 = carrée
 *   bit 3 (8)   : remplissage  0 = pleine     / 1 = creuse
 *   bit 4 (16)  : fond         0 = sans fond  / 1 = fond rouge  (5×5 uniquement)
 * 4×4 : 16 pièces, 16 cases. 5×5 : 32 pièces, 25 cases.
 *
 * Le plateau est un tableau de N×N cases (ligne par ligne).
 * Une case vaut null si vide, sinon l'index de la pièce.
 */

const ATTRIBUTES = [
  { key: 'color', bit: 1, labels: ['claire', 'foncée'] },
  { key: 'height', bit: 2, labels: ['petite', 'grande'] },
  { key: 'shape', bit: 4, labels: ['ronde', 'carrée'] },
  { key: 'fill', bit: 8, labels: ['pleine', 'creuse'] },
  { key: 'backdrop', bit: 16, labels: ['sans fond', 'fond rouge'] },
];

/**
 * Combinaisons gagnantes : N lignes, N colonnes, 2 diagonales.
 * La variante des carrés 2×2 n'existe qu'en 4×4 (un carré = 4 pièces).
 */
function buildLines(size, useSquares) {
  const lines = [];
  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) row.push(r * size + c);
    lines.push(row);
  }
  for (let c = 0; c < size; c++) {
    const col = [];
    for (let r = 0; r < size; r++) col.push(r * size + c);
    lines.push(col);
  }
  const diag = [], anti = [];
  for (let i = 0; i < size; i++) {
    diag.push(i * size + i);
    anti.push(i * size + (size - 1 - i));
  }
  lines.push(diag, anti);

  if (useSquares && size === 4) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const i = r * 4 + c;
        lines.push([i, i + 1, i + 4, i + 5]);
      }
    }
  }
  return lines;
}

/**
 * Renvoie la première combinaison gagnante du plateau, ou null.
 * Une combinaison gagne si toutes ses cases sont occupées et que les pièces
 * partagent au moins un bit (à 1 pour toutes, ou à 0 pour toutes) dans `mask`.
 */
function findWinningLine(board, lines, mask) {
  for (const line of lines) {
    let ones = mask, zeros = mask, full = true;
    for (let k = 0; k < line.length; k++) {
      const p = board[line[k]];
      if (p === null) { full = false; break; }
      ones &= p;
      zeros &= ~p;
    }
    if (full && (ones | zeros) !== 0) return line;
  }
  return null;
}

class QuartoGame {
  /**
   * @param {object} opts
   *   size: 4 | 5
   *   mode: '2p' | 'ai'
   *   aiLevel: 'facile' | 'moyen' | 'difficile'
   *   aiPlayer: 1 | 2  (quel joueur est piloté par l'IA en mode 'ai')
   *   useSquares: boolean (4×4 uniquement)
   */
  constructor(opts = {}) {
    this.size = opts.size === 5 ? 5 : 4;
    this.nCells = this.size * this.size;
    this.nAttrs = this.size;
    this.nPieces = 1 << this.nAttrs;
    this.mask = this.nPieces - 1;
    this.mode = opts.mode || '2p';
    this.aiLevel = opts.aiLevel || 'moyen';
    this.aiPlayer = opts.aiPlayer || 2;
    this.useSquares = this.size === 4 && !!opts.useSquares;
    this.lines = buildLines(this.size, this.useSquares);
    this.reset();
  }

  reset() {
    this.board = new Array(this.nCells).fill(null);
    this.available = new Set([...Array(this.nPieces).keys()]);
    this.currentPlayer = 1;      // le joueur qui doit agir
    this.phase = 'give';         // 'give' (choisir la pièce à donner) | 'place'
    this.pieceInHand = null;     // pièce à poser pendant la phase 'place'
    this.winner = null;          // null | 1 | 2 | 'draw'
    this.winningLine = null;
    this.lastPlaced = null;      // index de case du dernier coup (pour l'animation)
    this.history = [];
  }

  isAiTurn() {
    return this.mode === 'ai' && this.winner === null && this.currentPlayer === this.aiPlayer;
  }

  /** Le joueur courant donne une pièce à l'adversaire. Retour false si invalide. */
  givePiece(piece) {
    if (this.winner !== null || this.phase !== 'give') return false;
    if (!this.available.has(piece)) return false;
    this.pieceInHand = piece;
    this.available.delete(piece);
    this.phase = 'place';
    this.currentPlayer = this.currentPlayer === 1 ? 2 : 1; // l'adversaire va poser
    return true;
  }

  /** Le joueur courant pose la pièce en main sur `cell`. Retour false si invalide. */
  placePiece(cell) {
    if (this.winner !== null || this.phase !== 'place') return false;
    if (cell < 0 || cell >= this.nCells || this.board[cell] !== null) return false;
    this.board[cell] = this.pieceInHand;
    this.lastPlaced = cell;
    this.pieceInHand = null;

    const line = findWinningLine(this.board, this.lines, this.mask);
    if (line) {
      this.winner = this.currentPlayer;
      this.winningLine = line;
      return true;
    }
    // Nul quand le plateau est plein (en 5×5, il reste alors des pièces).
    if (!this.board.includes(null)) {
      this.winner = 'draw';
      return true;
    }
    this.phase = 'give'; // le même joueur choisit maintenant la pièce à donner
    return true;
  }
}

// Exposition (navigateur + éventuels tests Node).
if (typeof window !== 'undefined') {
  window.QuartoGame = QuartoGame;
  window.QuartoCore = { ATTRIBUTES, buildLines, findWinningLine };
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { QuartoGame, ATTRIBUTES, buildLines, findWinningLine };
}
