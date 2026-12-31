// Self-contained, zero-dependency Chess Rules Engine (UCI + FEN)
// Supports legal moves, check/checkmate/stalemate, castling, en passant, auto-queen promotion.

export const INITIAL_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const FILES = "abcdefgh";

export function squareToCoords(sq) {
  const f = FILES.indexOf(sq[0]);
  const r = 8 - Number(sq[1]);
  return [r, f];
}

export function coordsToSquare(r, f) {
  return `${FILES[f]}${8 - r}`;
}

export function inBounds(r, f) {
  return r >= 0 && r < 8 && f >= 0 && f < 8;
}

export function isWhite(p) {
  return p && p === p.toUpperCase();
}

export function pieceColor(p) {
  if (!p) return null;
  return isWhite(p) ? "w" : "b";
}

export function parseFEN(fen) {
  const [placement, turn, castling, ep, halfmove, fullmove] = fen.split(" ");
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  const rows = placement.split("/");
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (ch >= "1" && ch <= "8") {
        f += Number(ch);
      } else {
        board[r][f] = ch;
        f++;
      }
    }
  }
  return {
    board,
    turn,
    castling: castling === "-" ? "" : castling,
    ep: ep === "-" ? null : ep,
    halfmove: Number(halfmove || 0),
    fullmove: Number(fullmove || 1),
  };
}

export function serializeFEN(state) {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let row = "";
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = state.board[r][f];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += p;
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }
  return [
    rows.join("/"),
    state.turn,
    state.castling || "-",
    state.ep || "-",
    String(state.halfmove),
    String(state.fullmove),
  ].join(" ");
}

function cloneState(state) {
  return {
    board: state.board.map((row) => row.slice()),
    turn: state.turn,
    castling: state.castling,
    ep: state.ep,
    halfmove: state.halfmove,
    fullmove: state.fullmove,
  };
}

export function findKing(board, color) {
  const target = color === "w" ? "K" : "k";
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      if (board[r][f] === target) return [r, f];
    }
  }
  return null;
}

export function isSquareAttacked(board, tr, tf, byColor) {
  // Pawn attacks
  const pawnDir = byColor === "w" ? 1 : -1;
  const pawnChar = byColor === "w" ? "P" : "p";
  for (const df of [-1, 1]) {
    const pr = tr + pawnDir;
    const pf = tf + df;
    if (inBounds(pr, pf) && board[pr][pf] === pawnChar) return true;
  }

  // Knight attacks
  const knightChar = byColor === "w" ? "N" : "n";
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, df] of knightOffsets) {
    const nr = tr + dr;
    const nf = tf + df;
    if (inBounds(nr, nf) && board[nr][nf] === knightChar) return true;
  }

  // King attacks
  const kingChar = byColor === "w" ? "K" : "k";
  for (let dr = -1; dr <= 1; dr++) {
    for (let df = -1; df <= 1; df++) {
      if (dr === 0 && df === 0) continue;
      const kr = tr + dr;
      const kf = tf + df;
      if (inBounds(kr, kf) && board[kr][kf] === kingChar) return true;
    }
  }

  // Sliding orthogonal (Rook / Queen)
  const rookChar = byColor === "w" ? "R" : "r";
  const queenChar = byColor === "w" ? "Q" : "q";
  for (const [dr, df] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let r = tr + dr;
    let f = tf + df;
    while (inBounds(r, f)) {
      const p = board[r][f];
      if (p) {
        if (p === rookChar || p === queenChar) return true;
        break;
      }
      r += dr;
      f += df;
    }
  }

  // Sliding diagonal (Bishop / Queen)
  const bishopChar = byColor === "w" ? "B" : "b";
  for (const [dr, df] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    let r = tr + dr;
    let f = tf + df;
    while (inBounds(r, f)) {
      const p = board[r][f];
      if (p) {
        if (p === bishopChar || p === queenChar) return true;
        break;
      }
      r += dr;
      f += df;
    }
  }

  return false;
}

export function isInCheck(board, color) {
  const kingPos = findKing(board, color);
  if (!kingPos) return false;
  const opp = color === "w" ? "b" : "w";
  return isSquareAttacked(board, kingPos[0], kingPos[1], opp);
}

function generatePseudoMoves(state) {
  const moves = [];
  const { board, turn, castling, ep } = state;
  const opp = turn === "w" ? "b" : "w";

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p || pieceColor(p) !== turn) continue;
      const type = p.toLowerCase();
      const from = coordsToSquare(r, f);

      if (type === "p") {
        const dir = turn === "w" ? -1 : 1;
        const startRow = turn === "w" ? 6 : 1;
        const promoRow = turn === "w" ? 0 : 7;

        const r1 = r + dir;
        if (inBounds(r1, f) && !board[r1][f]) {
          const to = coordsToSquare(r1, f);
          moves.push({ from, to, promo: r1 === promoRow ? "q" : null });
          const r2 = r + dir * 2;
          if (r === startRow && !board[r2][f]) {
            moves.push({ from, to: coordsToSquare(r2, f), promo: null });
          }
        }

        for (const df of [-1, 1]) {
          const nf = f + df;
          if (!inBounds(r1, nf)) continue;
          const target = board[r1][nf];
          const to = coordsToSquare(r1, nf);
          if (target && pieceColor(target) === opp) {
            moves.push({ from, to, promo: r1 === promoRow ? "q" : null });
          } else if (ep && to === ep) {
            moves.push({ from, to, promo: null, enPassant: true });
          }
        }
      } else if (type === "n") {
        for (const [dr, df] of [
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2], [1, 2], [2, -1], [2, 1],
        ]) {
          const nr = r + dr;
          const nf = f + df;
          if (!inBounds(nr, nf)) continue;
          if (!board[nr][nf] || pieceColor(board[nr][nf]) === opp) {
            moves.push({ from, to: coordsToSquare(nr, nf), promo: null });
          }
        }
      } else if (type === "b" || type === "r" || type === "q") {
        const dirs = [];
        if (type === "b" || type === "q") dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        if (type === "r" || type === "q") dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        for (const [dr, df] of dirs) {
          let nr = r + dr;
          let nf = f + df;
          while (inBounds(nr, nf)) {
            const target = board[nr][nf];
            if (!target) {
              moves.push({ from, to: coordsToSquare(nr, nf), promo: null });
            } else {
              if (pieceColor(target) === opp) {
                moves.push({ from, to: coordsToSquare(nr, nf), promo: null });
              }
              break;
            }
            nr += dr;
            nf += df;
          }
        }
      } else if (type === "k") {
        for (let dr = -1; dr <= 1; dr++) {
          for (let df = -1; df <= 1; df++) {
            if (dr === 0 && df === 0) continue;
            const nr = r + dr;
            const nf = f + df;
            if (!inBounds(nr, nf)) continue;
            if (!board[nr][nf] || pieceColor(board[nr][nf]) === opp) {
              moves.push({ from, to: coordsToSquare(nr, nf), promo: null });
            }
          }
        }

        // Castling
        const homeRow = turn === "w" ? 7 : 0;
        if (r === homeRow && f === 4 && !isInCheck(board, turn)) {
          const kingSide = turn === "w" ? "K" : "k";
          const queenSide = turn === "w" ? "Q" : "q";
          if (
            castling.includes(kingSide) &&
            !board[homeRow][5] &&
            !board[homeRow][6] &&
            !isSquareAttacked(board, homeRow, 5, opp) &&
            !isSquareAttacked(board, homeRow, 6, opp)
          ) {
            moves.push({ from, to: coordsToSquare(homeRow, 6), promo: null, castle: "K" });
          }
          if (
            castling.includes(queenSide) &&
            !board[homeRow][3] &&
            !board[homeRow][2] &&
            !board[homeRow][1] &&
            !isSquareAttacked(board, homeRow, 3, opp) &&
            !isSquareAttacked(board, homeRow, 2, opp)
          ) {
            moves.push({ from, to: coordsToSquare(homeRow, 2), promo: null, castle: "Q" });
          }
        }
      }
    }
  }

  return moves;
}

export function applyMoveUnchecked(state, move) {
  const next = cloneState(state);
  const [fr, ff] = squareToCoords(move.from);
  const [tr, tf] = squareToCoords(move.to);
  const piece = next.board[fr][ff];
  const captured = next.board[tr][tf];
  const type = piece.toLowerCase();

  next.board[fr][ff] = null;

  // En passant capture
  if (type === "p" && move.enPassant) {
    const capRow = state.turn === "w" ? tr + 1 : tr - 1;
    next.board[capRow][tf] = null;
  }

  // Castling rook move
  if (type === "k" && Math.abs(tf - ff) === 2) {
    if (tf === 6) {
      next.board[tr][5] = next.board[tr][7];
      next.board[tr][7] = null;
    } else if (tf === 2) {
      next.board[tr][3] = next.board[tr][0];
      next.board[tr][0] = null;
    }
  }

  // Place moved (or promoted) piece
  if (type === "p" && (tr === 0 || tr === 7)) {
    const promoChar = move.promo || "q";
    next.board[tr][tf] = state.turn === "w" ? promoChar.toUpperCase() : promoChar.toLowerCase();
  } else {
    next.board[tr][tf] = piece;
  }

  // Update castling rights
  let c = next.castling;
  if (piece === "K") c = c.replace(/[KQ]/g, "");
  if (piece === "k") c = c.replace(/[kq]/g, "");
  if (move.from === "h1" || move.to === "h1") c = c.replace("K", "");
  if (move.from === "a1" || move.to === "a1") c = c.replace("Q", "");
  if (move.from === "h8" || move.to === "h8") c = c.replace("k", "");
  if (move.from === "a8" || move.to === "a8") c = c.replace("q", "");
  next.castling = c;

  // En passant target square
  if (type === "p" && Math.abs(tr - fr) === 2) {
    next.ep = coordsToSquare((fr + tr) / 2, ff);
  } else {
    next.ep = null;
  }

  // Clocks
  next.halfmove = type === "p" || captured ? 0 : state.halfmove + 1;
  if (state.turn === "b") next.fullmove = state.fullmove + 1;
  next.turn = state.turn === "w" ? "b" : "w";

  return next;
}

export function getLegalMoves(fen) {
  const state = parseFEN(fen);
  const pseudo = generatePseudoMoves(state);
  const legal = [];
  for (const move of pseudo) {
    const next = applyMoveUnchecked(state, move);
    if (!isInCheck(next.board, state.turn)) {
      legal.push({
        ...move,
        uci: `${move.from}${move.to}${move.promo || ""}`,
        piece: state.board[squareToCoords(move.from)[0]][squareToCoords(move.from)[1]],
      });
    }
  }
  return legal;
}

export function getGameStatus(fen) {
  const state = parseFEN(fen);
  const legalMoves = getLegalMoves(fen);
  const check = isInCheck(state.board, state.turn);

  if (legalMoves.length === 0) {
    if (check) {
      return {
        state: "checkmate",
        winner: state.turn === "w" ? "Black" : "White",
        inCheck: true,
        turn: state.turn,
        legalMoves,
      };
    }
    return {
      state: "stalemate",
      winner: null,
      inCheck: false,
      turn: state.turn,
      legalMoves,
    };
  }

  return {
    state: "playing",
    winner: null,
    inCheck: check,
    turn: state.turn,
    legalMoves,
  };
}

export function playUciMove(fen, uciInput) {
  const normalized = uciInput.trim().toLowerCase().replace(/[^a-h1-8qrbn]/g, "");
  const legal = getLegalMoves(fen);
  const match = legal.find(
    (m) => m.uci === normalized || `${m.from}${m.to}` === normalized
  );
  if (!match) {
    return { ok: false, reason: "Illegal move for the current board position." };
  }
  const state = parseFEN(fen);
  const next = applyMoveUnchecked(state, match);
  const nextFen = serializeFEN(next);
  const status = getGameStatus(nextFen);
  return {
    ok: true,
    move: match,
    fen: nextFen,
    status,
  };
}
