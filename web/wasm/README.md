# RouteMaze WebAssembly module

`maze.js` and `maze.wasm` are generated from `src/maze.c` with Emscripten. The
browser imports the ES module factory and calls only the exported C functions;
it does not inspect WebAssembly memory directly.

Rebuild on Windows:

```powershell
.\scripts\build-wasm.ps1 -Emcc path\to\emcc.bat
```

Rebuild on macOS/Linux after activating Emscripten:

```bash
./scripts/build-wasm.sh
```
