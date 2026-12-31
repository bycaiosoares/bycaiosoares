// Generates assets/snake-dark.svg and assets/snake-light.svg (840px wide, exact match to banner)
// Pure CSS-animated SVG (works natively in GitHub Profile READMEs without JS).
// 7 sequential green dots spawn one by one across a 40x7 grid; the crimson snake weaves
// across the grid to eat each one, growing +1 segment per dot, with a soft fade on loop reset.

import fs from "node:fs";
import path from "node:path";

const COLS = 40;
const ROWS = 7;
const CELL = 16;
const GAP = 4;
const PITCH = CELL + GAP; // 20
const PAD_X = 22;
const PAD_Y = 22;
const WIDTH = PAD_X * 2 + COLS * PITCH - GAP; // 840 (exact match to banner)
const HEIGHT = PAD_Y * 2 + ROWS * PITCH - GAP; // 180

const TARGETS = [
  [12, 1],
  [23, 5],
  [36, 2],
  [30, 6],
  [17, 4],
  [7, 6],
  [26, 0],
];

const INITIAL_BODY = [
  [4, 3],
  [3, 3],
  [2, 3],
  [1, 3],
];

function key(x, y) {
  return `${x},${y}`;
}

function bfsPath(body, target) {
  const [sx, sy] = body[0];
  const [tx, ty] = target;
  const blocked = new Set(body.slice(0, -1).map(([x, y]) => key(x, y)));

  const queue = [[sx, sy, []]];
  const visited = new Set([key(sx, sy)]);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const [x, y, pathSteps] = queue.shift();
    if (x === tx && y === ty) return pathSteps;

    for (const [dx, dy] of dirs) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
      const k = key(nx, ny);
      if (visited.has(k) || blocked.has(k)) continue;
      visited.add(k);
      queue.push([nx, ny, [...pathSteps, [nx, ny]]]);
    }
  }
  throw new Error(`No path from (${sx},${sy}) to (${tx},${ty})`);
}

function simulate() {
  let body = INITIAL_BODY.map(([x, y]) => [x, y]);
  const frames = [body.map(([x, y]) => [x, y])];
  const eatFrameIndices = [];

  for (const target of TARGETS) {
    const steps = bfsPath(body, target);
    for (let i = 0; i < steps.length; i++) {
      const nextHead = steps[i];
      const isEating = i === steps.length - 1;
      if (isEating) {
        body = [nextHead, ...body];
        eatFrameIndices.push(frames.length);
      } else {
        body = [nextHead, ...body.slice(0, -1)];
      }
      frames.push(body.map(([x, y]) => [x, y]));
    }
  }

  // Smooth wind-down glide after eating the 7th dot
  const windDownSteps = bfsPath(body, [37, 3]).slice(0, 12);
  for (const nextHead of windDownSteps) {
    body = [nextHead, ...body.slice(0, -1)];
    frames.push(body.map(([x, y]) => [x, y]));
  }

  return { frames, eatFrameIndices, maxLen: body.length };
}

function pct(step, total) {
  return ((step / total) * 100).toFixed(3);
}

function renderSVG(sim, theme) {
  const dark = theme === "dark";
  const { frames, eatFrameIndices, maxLen } = sim;
  const totalSteps = frames.length - 1;
  const durationSec = (totalSteps * 0.165).toFixed(1);

  const colors = dark
    ? {
        bg: "#0F0B0D",
        border: "rgba(220, 38, 38, 0.22)",
        cell: "#1A1417",
        cellStroke: "rgba(255, 255, 255, 0.03)",
        dot: "#39D353",
        dotGlow: "rgba(57, 211, 83, 0.34)",
        head: "#EF4444",
        bodyColors: [
          "#DC2626",
          "#C81E1E",
          "#B91C1C",
          "#A51818",
          "#991B1B",
          "#881717",
          "#7F1D1D",
          "#6E1818",
          "#5F1515",
          "#521313",
        ],
      }
    : {
        bg: "#FAF6F0",
        border: "rgba(153, 27, 27, 0.18)",
        cell: "#EDE5DC",
        cellStroke: "rgba(28, 17, 20, 0.04)",
        dot: "#1A7F37",
        dotGlow: "rgba(26, 127, 55, 0.25)",
        head: "#B91C1C",
        bodyColors: [
          "#C81E1E",
          "#DC2626",
          "#B91C1C",
          "#A51818",
          "#991B1B",
          "#881717",
          "#7F1D1D",
          "#6E1818",
          "#5F1515",
          "#521313",
        ],
      };

  const cssRules = [];

  // Subtle loop fade wrapper so restart feels calm and seamless
  cssRules.push(
    `@keyframes loopFade{0%{opacity:0}1.5%{opacity:1}97.5%{opacity:1}100%{opacity:0}}`
  );
  cssRules.push(
    `.snake-group{animation:loopFade ${durationSec}s linear infinite;}`
  );

  for (let seg = 0; seg < maxLen; seg++) {
    const kf = [];
    for (let f = 0; f < frames.length; f++) {
      const frame = frames[f];
      const p = pct(f, totalSteps);
      if (seg < frame.length) {
        const [cx, cy] = frame[seg];
        const x = PAD_X + cx * PITCH;
        const y = PAD_Y + cy * PITCH;
        kf.push(`${p}%{transform:translate(${x}px,${y}px);opacity:1}`);
      } else {
        const [tx, ty] = frame[frame.length - 1];
        const x = PAD_X + tx * PITCH;
        const y = PAD_Y + ty * PITCH;
        kf.push(`${p}%{transform:translate(${x}px,${y}px);opacity:0}`);
      }
    }
    cssRules.push(`@keyframes seg${seg}{${kf.join("")}}`);
    cssRules.push(`.s${seg}{animation:seg${seg} ${durationSec}s linear infinite;}`);
  }

  for (let i = 0; i < TARGETS.length; i++) {
    const appearStep = i === 0 ? 0 : eatFrameIndices[i - 1];
    const eatStep = eatFrameIndices[i];
    const pAppear = pct(appearStep, totalSteps);
    const pBeforeAppear = pct(Math.max(0, appearStep - 0.05), totalSteps);
    const pBeforeEat = pct(Math.max(0, eatStep - 0.05), totalSteps);
    const pEat = pct(eatStep, totalSteps);

    const kf =
      i === 0
        ? `0%,${pBeforeEat}%{opacity:1;transform:scale(1)}${pEat}%,100%{opacity:0;transform:scale(0.3)}`
        : `0%,${pBeforeAppear}%{opacity:0;transform:scale(0.3)}${pAppear}%,${pBeforeEat}%{opacity:1;transform:scale(1)}${pEat}%,100%{opacity:0;transform:scale(0.3)}`;

    cssRules.push(`@keyframes dot${i}{${kf}}`);
    cssRules.push(
      `.d${i}{transform-box:fill-box;transform-origin:center;animation:dot${i} ${durationSec}s step-end infinite;}`
    );
  }

  cssRules.push(
    `@keyframes applePulse{0%,100%{opacity:0.45;transform:scale(1)}50%{opacity:0.85;transform:scale(1.22)}}`
  );
  cssRules.push(
    `.pulse{transform-box:fill-box;transform-origin:center;animation:applePulse 1.4s ease-in-out infinite;}`
  );

  let gridSvg = "";
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = PAD_X + c * PITCH;
      const y = PAD_Y + r * PITCH;
      gridSvg += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="3.5" fill="${colors.cell}" stroke="${colors.cellStroke}" stroke-width="1"/>`;
    }
  }

  let dotsSvg = "";
  for (let i = 0; i < TARGETS.length; i++) {
    const [tx, ty] = TARGETS[i];
    const x = PAD_X + tx * PITCH;
    const y = PAD_Y + ty * PITCH;
    dotsSvg += `
    <g class="d${i}">
      <rect class="pulse" x="${x - 2}" y="${y - 2}" width="${CELL + 4}" height="${CELL + 4}" rx="5" fill="${colors.dotGlow}"/>
      <rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="4" fill="${colors.dot}"/>
    </g>`;
  }

  let snakeSvg = "";
  for (let seg = maxLen - 1; seg >= 0; seg--) {
    const isHead = seg === 0;
    const fill = isHead
      ? colors.head
      : colors.bodyColors[Math.min(seg - 1, colors.bodyColors.length - 1)];
    const inset = isHead ? 0 : Math.min(2.4, seg * 0.22);
    const size = (CELL - inset * 2).toFixed(2);
    const rx = isHead ? 4.5 : 3.8;
    snakeSvg += `<g class="s${seg}"><rect x="${inset.toFixed(2)}" y="${inset.toFixed(2)}" width="${size}" height="${size}" rx="${rx}" fill="${fill}"/></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="Animated contribution snake">
  <style>
    ${cssRules.join("\n    ")}
  </style>
  <rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" rx="14" fill="${colors.bg}"/>
  <rect x="0.75" y="0.75" width="${WIDTH - 1.5}" height="${HEIGHT - 1.5}" rx="13.25" fill="none" stroke="${colors.border}" stroke-width="1.5"/>
  <g>${gridSvg}</g>
  <g class="snake-group">
    <g>${dotsSvg}</g>
    <g>${snakeSvg}</g>
  </g>
</svg>
`;
}

const sim = simulate();
console.log(
  `Generated snake (${WIDTH}x${HEIGHT}): ${sim.frames.length} frames (~${((sim.frames.length - 1) * 0.165).toFixed(1)}s loop), ${TARGETS.length} sequential dots eaten at frames [${sim.eatFrameIndices.join(", ")}], final length ${sim.maxLen}`
);

const outDir = path.join(process.cwd(), "assets");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "snake-dark.svg"), renderSVG(sim, "dark"), "utf8");
fs.writeFileSync(path.join(outDir, "snake-light.svg"), renderSVG(sim, "light"), "utf8");
