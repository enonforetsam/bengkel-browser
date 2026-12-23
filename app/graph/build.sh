#!/bin/sh
set -eu
cd "$(dirname "$0")"
"${RUSTC:-rustc}" layout.rs --edition=2021 --target wasm32-unknown-unknown \
  --crate-type=cdylib -C opt-level=3 -C panic=abort -C lto=fat -C strip=symbols \
  -o ../src/layout.wasm
chmod 644 ../src/layout.wasm
