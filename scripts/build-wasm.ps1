param(
    [string]$Emcc = "emcc"
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$outputDirectory = Join-Path $projectRoot "web\wasm"
New-Item -ItemType Directory -Force -Path $outputDirectory | Out-Null

$exports = @(
    "_maze_create", "_maze_destroy", "_maze_width", "_maze_height", "_maze_cell_count",
    "_maze_reset_generation", "_maze_generate_step", "_maze_generate_all",
    "_maze_generation_complete", "_maze_generation_current", "_maze_generation_visited",
    "_maze_get_walls", "_maze_set_endpoints", "_maze_start", "_maze_finish",
    "_maze_reset_search", "_maze_solve", "_maze_exploration_count",
    "_maze_exploration_at", "_maze_path_count", "_maze_path_at", "_maze_inspected_count"
) | ConvertTo-Json -Compress

& $Emcc `
    (Join-Path $projectRoot "src\maze.c") `
    "-I$(Join-Path $projectRoot 'include')" `
    -std=c11 -Wall -Wextra -Wpedantic -Werror -O3 `
    -s MODULARIZE=1 `
    -s EXPORT_ES6=1 `
    -s ENVIRONMENT=web,node `
    -s FILESYSTEM=0 `
    -s ALLOW_MEMORY_GROWTH=1 `
    -s ASSERTIONS=1 `
    -s "EXPORTED_FUNCTIONS=$exports" `
    -s 'EXPORTED_RUNTIME_METHODS=["ccall"]' `
    -o (Join-Path $outputDirectory "maze.js")

if ($LASTEXITCODE -ne 0) {
    throw "Emscripten build failed with exit code $LASTEXITCODE"
}

Write-Host "Built web/wasm/maze.js and web/wasm/maze.wasm"
