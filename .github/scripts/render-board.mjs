import { parseFEN, squareToCoords, isInCheck, findKing, coordsToSquare } from "./chess-engine.mjs";

// Minimalist Twin Peaks / Black Lodge SVG Chessboard Renderer
// Crisp Staunton silhouettes on Black Lodge charcoal/ivory squares, framed by Red Room crimson velvet & chevron inlay.

const PIECE_PATHS = {
  p: `<path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/>`,
  r: `<g stroke-linejoin="round"><path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"/><path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/></g>`,
  n: `<g stroke-linejoin="round"><path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/></g>`,
  b: `<g stroke-linejoin="round"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/></g>`,
  q: `<g stroke-linejoin="round"><circle cx="6" cy="12" r="2.2"/><circle cx="14" cy="9" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/><circle cx="31" cy="9" r="2.2"/><circle cx="39" cy="12" r="2.2"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/></g>`,
  k: `<g stroke-linejoin="round"><path d="M22.5 11.63V6M20 8h5" fill="none" stroke-width="2.2"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/></g>`,
};

function renderPiece(piece, x, y, size) {
  const isWhite = piece === piece.toUpperCase();
  const type = piece.toLowerCase();
  const scale = size / 45;
  const fill = isWhite ? "#FAF6F0" : "#151214";
  const stroke = isWhite ? "#24191B" : "#E7DDD2";
  const strokeWidth = isWhite ? "1.6" : "1.35";

  return `
    <g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round">
      ${PIECE_PATHS[type]}
    </g>
  `;
}

export function renderBoardSVG({ fen, lastMove, gameNumber, statusText, theme = "dark" }) {
  const parsed = parseFEN(fen);
  const dark = theme === "dark";

  const width = 560;
  const height = 560;
  const sq = 54;
  const boardSize = sq * 8; // 432
  const ox = (width - boardSize) / 2; // 64
  const oy = 74;

  const palette = dark
    ? {
        frameBg: "#12090B",
        curtainA: "#581016",
        curtainB: "#34080C",
        curtainStroke: "rgba(239, 68, 68, 0.16)",
        borderOuter: "#3B1519",
        chevronLight: "rgba(245, 236, 224, 0.18)",
        chevronDark: "rgba(18, 9, 11, 0.55)",
        lightSq: "#EFE7DC",
        darkSq: "#2A1F21",
        lastFrom: "rgba(217, 119, 6, 0.34)",
        lastTo: "rgba(245, 158, 11, 0.48)",
        checkSq: "rgba(220, 38, 38, 0.62)",
        coord: "#BFA9A2",
        title: "#FAF5EE",
        subtitle: "#D6B7B2",
        turnDot: parsed.turn === "w" ? "#FAF5EE" : "#1D1517",
        turnDotStroke: "#DC2626",
      }
    : {
        frameBg: "#1A0D0F",
        curtainA: "#6B141C",
        curtainB: "#3E0A10",
        curtainStroke: "rgba(248, 113, 113, 0.2)",
        borderOuter: "#4B1A1F",
        chevronLight: "rgba(250, 245, 238, 0.22)",
        chevronDark: "rgba(20, 10, 12, 0.55)",
        lightSq: "#F5EFE6",
        darkSq: "#352629",
        lastFrom: "rgba(217, 119, 6, 0.32)",
        lastTo: "rgba(245, 158, 11, 0.46)",
        checkSq: "rgba(220, 38, 38, 0.6)",
        coord: "#D4BDB6",
        title: "#FAF5EE",
        subtitle: "#DEC2BC",
        turnDot: parsed.turn === "w" ? "#FAF5EE" : "#1D1517",
        turnDotStroke: "#DC2626",
      };

  const checkedKingSq = isInCheck(parsed.board, parsed.turn)
    ? (() => {
        const pos = findKing(parsed.board, parsed.turn);
        return pos ? coordsToSquare(pos[0], pos[1]) : null;
      })()
    : null;

  const lastFromSq = lastMove ? lastMove.slice(0, 2) : null;
  const lastToSq = lastMove ? lastMove.slice(2, 4) : null;

  // Build subtle Red Room velvet folds on left & right margins
  let curtainFolds = "";
  for (let x = 0; x < 54; x += 14) {
    curtainFolds += `<rect x="${x}" y="0" width="7" height="${height}" fill="rgba(0,0,0,0.16)" />`;
    curtainFolds += `<rect x="${width - x - 7}" y="0" width="7" height="${height}" fill="rgba(0,0,0,0.16)" />`;
  }

  // Build squares + highlights + pieces
  let squaresSvg = "";
  let piecesSvg = "";
  const files = "abcdefgh";

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const x = ox + f * sq;
      const y = oy + r * sq;
      const isLightSq = (r + f) % 2 === 0;
      const sqName = `${files[f]}${8 - r}`;
      squaresSvg += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="${isLightSq ? palette.lightSq : palette.darkSq}" />`;

      if (sqName === lastFromSq) {
        squaresSvg += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="${palette.lastFrom}" />`;
      } else if (sqName === lastToSq) {
        squaresSvg += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="${palette.lastTo}" />`;
      }

      if (sqName === checkedKingSq) {
        squaresSvg += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" fill="${palette.checkSq}" />`;
      }

      const piece = parsed.board[r][f];
      if (piece) {
        piecesSvg += renderPiece(piece, x + 2, y + 2, sq - 4);
      }
    }
  }

  // Coordinates
  let coordsSvg = "";
  for (let i = 0; i < 8; i++) {
    const fileX = ox + i * sq + sq / 2;
    const rankY = oy + i * sq + sq / 2 + 4;
    coordsSvg += `<text x="${fileX}" y="${oy + boardSize + 19}" text-anchor="middle" fill="${palette.coord}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" font-weight="600">${files[i]}</text>`;
    coordsSvg += `<text x="${ox - 14}" y="${rankY}" text-anchor="middle" fill="${palette.coord}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" font-weight="600">${8 - i}</text>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Black Lodge Chess Board — ${statusText}">
  <defs>
    <linearGradient id="velvetBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.curtainA}" />
      <stop offset="50%" stop-color="${palette.frameBg}" />
      <stop offset="100%" stop-color="${palette.curtainB}" />
    </linearGradient>
    <pattern id="chevronStrip" width="24" height="12" patternUnits="userSpaceOnUse">
      <path d="M0 10 L12 2 L24 10" fill="none" stroke="${palette.chevronLight}" stroke-width="2" />
    </pattern>
    <filter id="boardShadow" x="-8%" y="-8%" width="116%" height="116%">
      <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000000" flood-opacity="0.5" />
    </filter>
  </defs>

  <!-- Red Room Frame -->
  <rect x="0" y="0" width="${width}" height="${height}" rx="18" fill="url(#velvetBg)" />
  <g clip-path="inset(0 round 18px)">
    ${curtainFolds}
  </g>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="17.25" fill="none" stroke="${palette.curtainStroke}" stroke-width="1.5" />

  <!-- Subtle Black Lodge Chevron Trim (top & bottom) -->
  <rect x="${ox}" y="54" width="${boardSize}" height="10" fill="url(#chevronStrip)" opacity="0.85" />
  <rect x="${ox}" y="${oy + boardSize + 30}" width="${boardSize}" height="10" fill="url(#chevronStrip)" opacity="0.7" />

  <!-- Header -->
  <text x="${ox}" y="35" fill="${palette.title}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="13.5" font-weight="700" letter-spacing="1.6">BLACK LODGE CHESS</text>
  <text x="${ox + 186}" y="35" fill="${palette.subtitle}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5" opacity="0.85">GAME #${gameNumber}</text>

  <!-- Turn / Status Indicator -->
  <g transform="translate(${ox + boardSize}, 31)">
    <circle cx="-6" cy="-4" r="5" fill="${palette.turnDot}" stroke="${palette.turnDotStroke}" stroke-width="1.6" />
    <text x="-18" y="0" text-anchor="end" fill="${palette.subtitle}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="12" font-weight="600">${statusText}</text>
  </g>

  <!-- Board Container -->
  <g filter="url(#boardShadow)">
    <rect x="${ox - 2}" y="${oy - 2}" width="${boardSize + 4}" height="${boardSize + 4}" rx="4" fill="${palette.borderOuter}" />
    <g>
      ${squaresSvg}
    </g>
    <g>
      ${piecesSvg}
    </g>
  </g>

  <!-- Coordinates -->
  <g>
    ${coordsSvg}
  </g>
</svg>
`;
}
