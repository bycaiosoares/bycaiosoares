import fs from "node:fs";
import path from "node:path";
import { INITIAL_FEN, getGameStatus, playUciMove } from "./chess-engine.mjs";
import { renderBoardSVG } from "./render-board.mjs";

const REPO = process.env.GITHUB_REPOSITORY || "bycaiosoares/bycaiosoares";
const ROOT = process.cwd();
const STATE_PATH = path.join(ROOT, "chess", "state.json");
const BOARD_DARK_PATH = path.join(ROOT, "chess", "board-dark.svg");
const BOARD_LIGHT_PATH = path.join(ROOT, "chess", "board-light.svg");
const README_PATH = path.join(ROOT, "README.md");
const RESULT_PATH = path.join(ROOT, "chess", "last-action-result.json");

const PIECE_NAMES = {
  p: "Pawn",
  n: "Knight",
  b: "Bishop",
  r: "Rook",
  q: "Queen",
  k: "King",
};

const PIECE_SYMBOLS = {
  P: "♙", N: "♘", B: "♗", R: "♖", Q: "♕", K: "♔",
  p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚",
};

const LYNCH_REPLIES = [
  "Damn fine move.",
  "The owls approve of that move.",
  "Through the darkness of future past, the board shifts.",
  "A damn fine cup of coffee — and a clean move.",
  "Every day, once a day, give yourself a present. Like that move.",
];

function defaultState(gameNumber = 1) {
  return {
    gameNumber,
    fen: INITIAL_FEN,
    lastMove: null,
    moves: [],
  };
}

function loadState() {
  if (!fs.existsSync(STATE_PATH)) {
    return defaultState(1);
  }
  return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n", "utf8");
}

function statusLabel(status) {
  if (status.state === "checkmate") return `Checkmate · ${status.winner} wins`;
  if (status.state === "stalemate") return "Stalemate · Draw";
  const side = status.turn === "w" ? "White to move" : "Black to move";
  return status.inCheck ? `${side} (Check)` : side;
}

function issueLink(command, bodyText) {
  const title = encodeURIComponent(`chess: ${command}`);
  const body = encodeURIComponent(bodyText);
  return `https://github.com/${REPO}/issues/new?title=${title}&body=${body}`;
}

function buildChessMarkdown(state, status) {
  const cacheBust = `v=${state.gameNumber}-${state.moves.length}`;
  const darkUrl = `./chess/board-dark.svg?${cacheBust}`;
  const lightUrl = `./chess/board-light.svg?${cacheBust}`;

  const lines = [];
  lines.push(`<picture>`);
  lines.push(`  <source media="(prefers-color-scheme: dark)" srcset="${darkUrl}" />`);
  lines.push(`  <source media="(prefers-color-scheme: light)" srcset="${lightUrl}" />`);
  lines.push(`  <img alt="Black Lodge Chess — ${statusLabel(status)}" src="${darkUrl}" width="460" />`);
  lines.push(`</picture>`);
  lines.push("");

  if (status.state !== "playing") {
    const newUrl = issueLink(
      "new",
      "Just click 'Create' to begin a new game in the Black Lodge."
    );
    lines.push(
      `**${statusLabel(status)}** — [Start a new game](${newUrl})`
    );
  } else {
    const sideName = status.turn === "w" ? "White" : "Black";
    lines.push(`<details>`);
    lines.push(`<summary><strong>Play a move</strong> — ${sideName} to move</summary>`);
    lines.push("");
    lines.push(`Pick any legal destination below and submit the pre-filled issue to move the piece on this board.`);
    lines.push("");

    // Group legal moves by origin square
    const grouped = new Map();
    for (const m of status.legalMoves) {
      if (!grouped.has(m.from)) {
        grouped.set(m.from, { piece: m.piece, targets: [] });
      }
      grouped.get(m.from).targets.push(m);
    }

    lines.push(`| Piece | From | Legal moves |`);
    lines.push(`| :---: | :---: | :--- |`);
    for (const [from, info] of grouped.entries()) {
      const sym = PIECE_SYMBOLS[info.piece] || info.piece;
      const name = PIECE_NAMES[info.piece.toLowerCase()];
      const links = info.targets
        .map((m) => {
          const label = m.promo ? `${m.to}=Q` : m.to;
          const url = issueLink(
            m.uci,
            `Just click "Create" to play ${m.from} → ${m.to} in the Black Lodge.`
          );
          return `[${label}](${url})`;
        })
        .join(" · ");
      lines.push(`| ${sym} ${name} | \`${from}\` | ${links} |`);
    }
    lines.push("");
    lines.push(`</details>`);
  }

  // Compact collapsible move history
  lines.push("");
  lines.push(`<details>`);
  lines.push(`<summary>Recent moves (${state.moves.length})</summary>`);
  lines.push("");
  if (state.moves.length === 0) {
    lines.push(`*No moves played yet. Make the opening move above.*`);
  } else {
    lines.push(`| # | Move | Player |`);
    lines.push(`| :---: | :---: | :--- |`);
    const recent = state.moves.slice(-8).reverse();
    for (const entry of recent) {
      lines.push(`| ${entry.ply} | \`${entry.from} → ${entry.to}\` | [@${entry.player}](https://github.com/${entry.player}) |`);
    }
  }
  lines.push("");
  lines.push(`</details>`);

  return lines.join("\n");
}

function updateReadme(chessBlock) {
  const readme = fs.readFileSync(README_PATH, "utf8");
  const startMarker = "<!-- CHESS:START -->";
  const endMarker = "<!-- CHESS:END -->";
  const startIdx = readme.indexOf(startMarker);
  const endIdx = readme.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1) {
    throw new Error("README.md is missing <!-- CHESS:START --> / <!-- CHESS:END --> markers.");
  }

  const updated =
    readme.slice(0, startIdx + startMarker.length) +
    "\n" +
    chessBlock +
    "\n" +
    readme.slice(endIdx);

  fs.writeFileSync(README_PATH, updated, "utf8");
}

function renderAll(state) {
  const status = getGameStatus(state.fen);
  const label = statusLabel(status);

  fs.writeFileSync(
    BOARD_DARK_PATH,
    renderBoardSVG({
      fen: state.fen,
      lastMove: state.lastMove,
      gameNumber: state.gameNumber,
      statusText: label,
      theme: "dark",
    }),
    "utf8"
  );

  fs.writeFileSync(
    BOARD_LIGHT_PATH,
    renderBoardSVG({
      fen: state.fen,
      lastMove: state.lastMove,
      gameNumber: state.gameNumber,
      statusText: label,
      theme: "light",
    }),
    "utf8"
  );

  updateReadme(buildChessMarkdown(state, status));
  return status;
}

// CLI modes:
//   node play-move.mjs --init
//   node play-move.mjs --title "chess: e2e4" --author "username"
const args = process.argv.slice(2);
const getArg = (flag) => {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : null;
};

const isInit = args.includes("--init");
const issueTitle = getArg("--title") || "";
const author = (getArg("--author") || "guest").replace(/^@/, "");

let state = loadState();
let result = { changed: false, comment: "" };

if (isInit) {
  saveState(state);
  const status = renderAll(state);
  result = { changed: true, comment: `Initialized board (${statusLabel(status)}).` };
} else {
  const match = issueTitle.match(/^chess:\s*(.+)$/i);
  if (!match) {
    result = { changed: false, comment: "Ignored non-chess issue." };
  } else {
    const command = match[1].trim().toLowerCase();
    const currentStatus = getGameStatus(state.fen);

    if (command === "new") {
      if (currentStatus.state === "playing" && state.moves.length < 2) {
        result = {
          changed: false,
          comment: `@${author}, the current game just started — make a move from the board first.`,
        };
      } else {
        state = defaultState(state.gameNumber + 1);
        saveState(state);
        renderAll(state);
        result = {
          changed: true,
          comment: `☕ Game #${state.gameNumber} has begun in the Black Lodge. White to move, @${author}.`,
        };
      }
    } else if (currentStatus.state !== "playing") {
      result = {
        changed: false,
        comment: `This game has already ended (${statusLabel(currentStatus)}). Use the **Start a new game** link in the README to open a fresh board, @${author}.`,
      };
    } else {
      const outcome = playUciMove(state.fen, command);
      if (!outcome.ok) {
        result = {
          changed: false,
          comment: `@${author}, \`${command}\` isn't a legal move right now (another visitor may have moved first). Refresh the profile README to pick from the latest moves.`,
        };
      } else {
        state.fen = outcome.fen;
        state.lastMove = outcome.move.uci;
        state.moves.push({
          ply: state.moves.length + 1,
          from: outcome.move.from,
          to: outcome.move.to,
          uci: outcome.move.uci,
          player: author,
        });
        saveState(state);
        const nextStatus = renderAll(state);

        const quote = LYNCH_REPLIES[state.moves.length % LYNCH_REPLIES.length];
        if (nextStatus.state === "checkmate") {
          result = {
            changed: true,
            comment: `☕ **Checkmate!** @${author} played \`${outcome.move.from} → ${outcome.move.to}\` and **${nextStatus.winner}** wins Game #${state.gameNumber}. The owls have spoken.`,
          };
        } else if (nextStatus.state === "stalemate") {
          result = {
            changed: true,
            comment: `☕ **Stalemate!** @${author} played \`${outcome.move.from} → ${outcome.move.to}\`. Game #${state.gameNumber} ends in a draw.`,
          };
        } else {
          result = {
            changed: true,
            comment: `☕ ${quote} @${author} played \`${outcome.move.from} → ${outcome.move.to}\`. Next: **${statusLabel(nextStatus)}**.`,
          };
        }
      }
    }
  }
}

fs.mkdirSync(path.dirname(RESULT_PATH), { recursive: true });
fs.writeFileSync(RESULT_PATH, JSON.stringify(result, null, 2) + "\n", "utf8");
console.log(result.comment);
