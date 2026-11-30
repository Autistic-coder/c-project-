#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "$project_root/web/wasm"

emcc "$project_root/src/maze.c" \
  -I"$project_root/include" \
  -std=c11 -Wall -Wextra -Wpedantic -Werror -O3 \
  -s MODULARIZE=1 \
  -s EXPORT_ES6=1 \
  -s ENVIRONMENT=web,node \
  -s FILESYSTEM=0 \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s ASSERTIONS=1 \
  -s 'EXPORTED_FUNCTIONS=["_maze_create","_maze_destroy","_maze_width","_maze_height","_maze_cell_count","_maze_reset_generation","_maze_generate_step","_maze_generate_all","_maze_generation_complete","_maze_generation_current","_maze_generation_visited","_maze_get_walls","_maze_set_endpoints","_maze_start","_maze_finish","_maze_reset_search","_maze_solve","_maze_exploration_count","_maze_exploration_at","_maze_path_count","_maze_path_at","_maze_inspected_count"]' \
  -s 'EXPORTED_RUNTIME_METHODS=["ccall"]' \
  -o "$project_root/web/wasm/maze.js"

echo "Built web/wasm/maze.js and web/wasm/maze.wasm"
