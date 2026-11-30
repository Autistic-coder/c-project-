import createMazeModule from "./wasm/maze.js";

const WALL_TOP = 1;
const WALL_RIGHT = 2;
const WALL_BOTTOM = 4;
const WALL_LEFT = 8;
const DFS = 1;
const BFS = 2;
const colors = { paper: "#faf8f1", ink: "#171814", lime: "#c7f23a", coral: "#e87861", sage: "#cbd4c4" };

const elements = Object.fromEntries([
  "maze", "canvas-wrap", "loading", "status", "engine-state", "size", "algorithm", "seed",
  "random-seed", "speed", "speed-output", "generate", "solve", "pause", "reset", "solver-key",
  "stat-algorithm", "stat-grid", "stat-generation", "stat-inspected", "stat-route", "stat-time",
  "stat-seed", "comparison", "dfs-inspected", "dfs-route", "dfs-time", "bfs-inspected",
  "bfs-route", "bfs-time"
].map(id => [id, document.getElementById(id)]));

const canvas = elements.maze;
const context = canvas.getContext("2d");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let Module;
let maze = 0;
let width = 25;
let height = 19;
let start = 0;
let finish = width * height - 1;
let state = "loading";
let paused = false;
let frame = 0;
let exploration = [];
let route = [];
let visibleExploration = new Set();
let visibleRoute = [];
let animationIndex = 0;
let routeAnimationIndex = 0;
let comparison = {};

function setStatus(message) {
  elements.status.textContent = message;
}

function selectedSize() {
  return elements.size.value.split("x").map(Number);
}

function selectedSeed() {
  const value = Math.trunc(Number(elements.seed.value));
  return Number.isFinite(value) && value > 0 ? value >>> 0 : 1;
}

function algorithmName(value = Number(elements.algorithm.value)) {
  return value === DFS ? "DFS" : "BFS";
}

function speedLabel() {
  return ["Very slow", "Slow", "Medium", "Fast", "Instant"][Number(elements.speed.value) - 1];
}

function stepsPerFrame(kind) {
  if (reducedMotion.matches || Number(elements.speed.value) === 5) return Number.MAX_SAFE_INTEGER;
  const generation = [1, 2, 6, 18][Number(elements.speed.value) - 1];
  const solving = [1, 2, 5, 14][Number(elements.speed.value) - 1];
  return kind === "generation" ? generation : solving;
}

function updateControls() {
  const active = state === "generating" || state === "solving";
  elements.generate.disabled = state === "loading" || active;
  elements.solve.disabled = state !== "ready";
  elements.pause.disabled = !active;
  elements.pause.textContent = paused ? "Resume" : "Pause";
  elements.reset.disabled = state === "loading" || active;
  elements.size.disabled = active || state === "loading";
  elements.seed.disabled = active || state === "loading";
  elements["random-seed"].disabled = active || state === "loading";
  elements.algorithm.disabled = active || state === "loading";
}

function updateStats() {
  elements["stat-algorithm"].textContent = algorithmName();
  elements["stat-grid"].textContent = `${width} × ${height}`;
  elements["stat-seed"].textContent = String(selectedSeed());
  elements["solver-key"].textContent = algorithmName() === "DFS" ? "D" : "B";
}

function resetVisualSearch() {
  exploration = [];
  route = [];
  visibleExploration = new Set();
  visibleRoute = [];
  animationIndex = 0;
  routeAnimationIndex = 0;
  elements["stat-inspected"].textContent = "—";
  elements["stat-route"].textContent = "—";
  elements["stat-time"].textContent = "—";
}

function clearComparison() {
  comparison = {};
  elements.comparison.hidden = true;
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.max(1, Math.round(rect.width * ratio));
  const pixelHeight = Math.max(1, Math.round(rect.height * ratio));
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  draw();
}

function geometry() {
  const padding = Math.max(8, Math.min(canvas.width, canvas.height) * .025);
  const cell = Math.min((canvas.width - padding * 2) / width, (canvas.height - padding * 2) / height);
  return {
    cell,
    left: (canvas.width - cell * width) / 2,
    top: (canvas.height - cell * height) / 2
  };
}

function cellCenter(index, layout) {
  return {
    x: layout.left + (index % width + .5) * layout.cell,
    y: layout.top + (Math.floor(index / width) + .5) * layout.cell
  };
}

function fillCell(index, color, inset, layout) {
  const x = layout.left + (index % width) * layout.cell + inset;
  const y = layout.top + Math.floor(index / width) * layout.cell + inset;
  context.fillStyle = color;
  context.fillRect(x, y, Math.max(0, layout.cell - inset * 2), Math.max(0, layout.cell - inset * 2));
}

function drawMarker(index, label, color, textColor, layout) {
  const center = cellCenter(index, layout);
  const radius = Math.max(3, layout.cell * .27);
  context.fillStyle = color;
  context.beginPath();
  context.arc(center.x, center.y, radius, 0, Math.PI * 2);
  context.fill();
  if (layout.cell > 15) {
    context.fillStyle = textColor;
    context.font = `800 ${Math.max(8, layout.cell * .28)}px Arial`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(label, center.x, center.y + .5);
  }
}

function draw() {
  context.fillStyle = colors.paper;
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (!Module || !maze) return;
  const layout = geometry();
  for (const index of visibleExploration) fillCell(index, colors.sage, 1, layout);
  for (const index of visibleRoute) fillCell(index, colors.lime, 1, layout);

  if (visibleRoute.length > 1) {
    context.strokeStyle = colors.ink;
    context.lineWidth = Math.max(1, layout.cell * .09);
    context.lineJoin = "miter";
    context.beginPath();
    visibleRoute.forEach((index, position) => {
      const point = cellCenter(index, layout);
      if (position === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
    context.stroke();
  }

  context.strokeStyle = colors.ink;
  context.lineWidth = Math.max(1, Math.min(3, layout.cell * .1));
  context.lineCap = "square";
  context.beginPath();
  for (let index = 0; index < width * height; index += 1) {
    const walls = Module._maze_get_walls(maze, index);
    const x = layout.left + (index % width) * layout.cell;
    const y = layout.top + Math.floor(index / width) * layout.cell;
    if (walls & WALL_TOP) { context.moveTo(x, y); context.lineTo(x + layout.cell, y); }
    if (walls & WALL_RIGHT) { context.moveTo(x + layout.cell, y); context.lineTo(x + layout.cell, y + layout.cell); }
    if (walls & WALL_BOTTOM) { context.moveTo(x, y + layout.cell); context.lineTo(x + layout.cell, y + layout.cell); }
    if (walls & WALL_LEFT) { context.moveTo(x, y); context.lineTo(x, y + layout.cell); }
  }
  context.stroke();

  if (state === "generating") {
    const current = Module._maze_generation_current(maze);
    if (current >= 0) fillCell(current, colors.coral, layout.cell * .22, layout);
  }
  drawMarker(start, "S", colors.ink, colors.paper, layout);
  drawMarker(finish, "F", colors.coral, colors.ink, layout);
}

function stopFrame() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

function generateMaze() {
  if (!Module || state === "generating" || state === "solving") return;
  stopFrame();
  if (maze) Module._maze_destroy(maze);
  [width, height] = selectedSize();
  start = 0;
  finish = width * height - 1;
  maze = Module._maze_create(width, height, selectedSeed());
  if (!maze) {
    state = "error";
    setStatus("The C engine could not allocate this maze.");
    updateControls();
    return;
  }
  resetVisualSearch();
  clearComparison();
  state = "generating";
  paused = false;
  elements["stat-generation"].textContent = "Building";
  setStatus("Carving passages with randomized DFS…");
  updateStats();
  updateControls();
  draw();
  frame = requestAnimationFrame(generationFrame);
}

function generationFrame() {
  if (state !== "generating") return;
  if (!paused) {
    const steps = stepsPerFrame("generation");
    for (let i = 0; i < steps; i += 1) {
      if (Module._maze_generate_step(maze) === 0) {
        state = "ready";
        elements["stat-generation"].textContent = "Complete";
        setStatus("Maze complete. Choose a solver or reposition the endpoints.");
        updateControls();
        draw();
        return;
      }
    }
    const visited = Module._maze_generation_visited(maze);
    elements["stat-generation"].textContent = `${Math.round(visited / (width * height) * 100)}%`;
    draw();
  }
  frame = requestAnimationFrame(generationFrame);
}

function readResult(getCount, getAt) {
  const count = getCount(maze);
  return Array.from({ length: count }, (_, index) => getAt(maze, index));
}

function runSolver(forcedAlgorithm) {
  if (state !== "ready") return;
  const algorithm = forcedAlgorithm || Number(elements.algorithm.value);
  elements.algorithm.value = String(algorithm);
  updateStats();
  resetVisualSearch();
  Module._maze_reset_search(maze);
  const started = performance.now();
  const solved = Module._maze_solve(maze, algorithm);
  const elapsed = performance.now() - started;
  if (!solved) {
    setStatus("No route found. Generate a fresh maze and try again.");
    return;
  }
  exploration = readResult(Module._maze_exploration_count, Module._maze_exploration_at);
  route = readResult(Module._maze_path_count, Module._maze_path_at);
  const result = { inspected: exploration.length, route: Math.max(0, route.length - 1), time: elapsed };
  comparison[algorithm] = result;
  elements["stat-inspected"].textContent = result.inspected.toLocaleString();
  elements["stat-route"].textContent = `${result.route} steps`;
  elements["stat-time"].textContent = `${result.time.toFixed(3)} ms`;
  state = "solving";
  paused = false;
  setStatus(`${algorithmName(algorithm)} is tracing explored cells…`);
  updateControls();
  updateComparison();
  frame = requestAnimationFrame(solverFrame);
}

function solverFrame() {
  if (state !== "solving") return;
  if (!paused) {
    const steps = stepsPerFrame("solver");
    if (animationIndex < exploration.length) {
      const end = Math.min(exploration.length, animationIndex + steps);
      while (animationIndex < end) visibleExploration.add(exploration[animationIndex++]);
    } else if (routeAnimationIndex < route.length) {
      const end = Math.min(route.length, routeAnimationIndex + Math.max(1, Math.ceil(steps / 2)));
      while (routeAnimationIndex < end) visibleRoute.push(route[routeAnimationIndex++]);
    } else {
      state = "ready";
      setStatus(`${algorithmName()} finished: ${route.length - 1} steps across ${exploration.length} inspected cells.`);
      updateControls();
      draw();
      return;
    }
    draw();
  }
  frame = requestAnimationFrame(solverFrame);
}

function updateComparison() {
  for (const [algorithm, prefix] of [[DFS, "dfs"], [BFS, "bfs"]]) {
    const result = comparison[algorithm];
    elements[`${prefix}-inspected`].textContent = result ? result.inspected.toLocaleString() : "—";
    elements[`${prefix}-route`].textContent = result ? `${result.route} steps` : "—";
    elements[`${prefix}-time`].textContent = result ? `${result.time.toFixed(3)} ms` : "—";
  }
  elements.comparison.hidden = !(comparison[DFS] && comparison[BFS]);
}

function togglePause() {
  if (state !== "generating" && state !== "solving") return;
  paused = !paused;
  setStatus(paused ? "Animation paused." : state === "generating" ? "Carving passages with randomized DFS…" : `${algorithmName()} is tracing explored cells…`);
  updateControls();
}

function resetSearch() {
  if (!Module || !maze || state !== "ready") return;
  Module._maze_reset_search(maze);
  resetVisualSearch();
  setStatus("Search cleared. The maze and endpoints are unchanged.");
  draw();
}

function placeEndpoint(event) {
  if (state !== "ready" || !maze) return;
  const rect = canvas.getBoundingClientRect();
  const ratioX = canvas.width / rect.width;
  const ratioY = canvas.height / rect.height;
  const layout = geometry();
  const x = (event.clientX - rect.left) * ratioX;
  const y = (event.clientY - rect.top) * ratioY;
  const column = Math.floor((x - layout.left) / layout.cell);
  const row = Math.floor((y - layout.top) / layout.cell);
  if (column < 0 || column >= width || row < 0 || row >= height) return;
  const index = row * width + column;
  const endpoint = document.querySelector('input[name="endpoint"]:checked').value;
  if ((endpoint === "start" && index === finish) || (endpoint === "finish" && index === start)) {
    setStatus("Start and finish must occupy different cells.");
    return;
  }
  if (endpoint === "start") start = index;
  else finish = index;
  Module._maze_set_endpoints(maze, start, finish);
  resetVisualSearch();
  clearComparison();
  setStatus(`${endpoint === "start" ? "Start" : "Finish"} moved to row ${row + 1}, column ${column + 1}.`);
  draw();
}

elements.generate.addEventListener("click", generateMaze);
elements.solve.addEventListener("click", () => runSolver());
elements.pause.addEventListener("click", togglePause);
elements.reset.addEventListener("click", resetSearch);
elements.size.addEventListener("change", generateMaze);
elements.algorithm.addEventListener("change", updateStats);
elements.speed.addEventListener("input", () => { elements["speed-output"].textContent = speedLabel(); });
elements["random-seed"].addEventListener("click", () => {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  elements.seed.value = String(values[0] || 1);
  updateStats();
});
canvas.addEventListener("click", placeEndpoint);
new ResizeObserver(resizeCanvas).observe(elements["canvas-wrap"]);

document.addEventListener("keydown", event => {
  const textEntry = event.target instanceof HTMLInputElement && ["number", "text", "search", "email", "url", "tel"].includes(event.target.type);
  if (textEntry || event.target instanceof HTMLSelectElement) return;
  if (event.code === "Space") { event.preventDefault(); togglePause(); return; }
  const key = event.key.toLowerCase();
  if (key === "g") generateMaze();
  if (key === "d") runSolver(DFS);
  if (key === "b") runSolver(BFS);
  if (key === "r") resetSearch();
});

try {
  Module = await createMazeModule({ locateFile: file => `./wasm/${file}` });
  elements.loading.hidden = true;
  elements["engine-state"].textContent = "WASM · ready";
  state = "ready";
  updateStats();
  updateControls();
  generateMaze();
} catch (error) {
  console.error(error);
  state = "error";
  elements.loading.textContent = "The WebAssembly engine could not load.";
  elements["engine-state"].textContent = "WASM · error";
  setStatus("Engine load failed. Refresh the page to try again.");
  updateControls();
}
