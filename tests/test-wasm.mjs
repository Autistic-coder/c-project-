import assert from "node:assert/strict";
import createMazeModule from "../web/wasm/maze.js";

const requiredExports = [
  "_maze_create", "_maze_destroy", "_maze_generate_step", "_maze_generate_all",
  "_maze_get_walls", "_maze_set_endpoints", "_maze_solve", "_maze_exploration_at",
  "_maze_path_at", "_maze_path_count", "_maze_reset_search"
];

const Module = await createMazeModule();
for (const name of requiredExports) assert.equal(typeof Module[name], "function", `${name} export`);

for (const [width, height, seed] of [[17, 13, 11], [25, 19, 22], [35, 25, 33]]) {
  const maze = Module._maze_create(width, height, seed);
  assert.notEqual(maze, 0, `${width}x${height} allocation`);
  try {
    assert.equal(Module._maze_generate_all(maze), 1);
    assert.equal(Module._maze_cell_count(maze), width * height);
    assert.equal(Module._maze_set_endpoints(maze, 1, width * height - 2), 1);
    assert.equal(Module._maze_solve(maze, 1), 1, "DFS reaches finish");
    const dfsPath = Module._maze_path_count(maze);
    assert.ok(dfsPath > 1);
    assert.equal(Module._maze_path_at(maze, 0), 1);
    assert.equal(Module._maze_path_at(maze, dfsPath - 1), width * height - 2);
    Module._maze_reset_search(maze);
    assert.equal(Module._maze_solve(maze, 2), 1, "BFS reaches finish");
    assert.ok(Module._maze_path_count(maze) > 1);
  } finally {
    Module._maze_destroy(maze);
  }
}

console.log("PASS: WebAssembly exports loaded and solved all supported grid sizes");
