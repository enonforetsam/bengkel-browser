# Browser graph layout

The force calculation is independent of editing and storage. For 64 or more displayed nodes the browser starts a disposable worker and passes anonymous node numbers, types and edges. Page text, card titles and files stay on the main thread. Changing the selection does not recalculate the layout. Changing the filter or leaving Graph cancels pending work.

The worker uses a small Rust module compiled to WebAssembly. It has fixed buffers for up to 768 nodes and 8,192 edges. Its only job is to settle positions. It uses the same initial coordinates and forces as [the JavaScript map](../../web/map.js). Unsupported or oversized graphs and module load failures use JavaScript. Small graphs and browsers without workers run the JavaScript path directly. Graph coordinates never change Canvas positions.

## Rebuild and verify

The generated `app/src/layout.wasm` is checked in, so ordinary site builds need only Node. To rebuild from the repo root, install Rust with the `wasm32-unknown-unknown` target and run the following commands. Set `RUSTC` to an alternate compiler path if needed.

```sh
sh app/graph/build.sh
node app/test/layout-benchmark.js
node site/build.js
node app/test/connected-check.js
```

The browser test requires Playwright, Chromium and WebKit. It loads the worker through a loopback HTTP server and also checks a missing Wasm file.

## Measurement

An example run on the Linux VPS with Node 22.22.2 and rustc 1.100.1 used the median of three warm runs per graph and engine. The benchmark measures position calculation, including data conversion. Browser startup, loading the worker, compilation and rendering are excluded. Times vary with hardware and system load.

| Nodes | JavaScript | Rust/Wasm |
| ---: | ---: | ---: |
| 40 | 2.68 ms | 1.94 ms |
| 140 | 28.51 ms | 19.25 ms |
| 300 | 104.71 ms | 72.07 ms |
| 500 | 116.23 ms | 74.13 ms |

Maximum coordinate difference was zero in this run. Both paths use 320 simulation steps at up to 400 nodes and 160 steps above that threshold. The benchmark checks parity within 0.01 units. It has no timing assertion.
