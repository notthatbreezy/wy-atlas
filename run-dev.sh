#!/bin/bash
# Quick script to run Sticky Notes in development mode

cd "$(dirname "$0")"

echo "🚀 Starting Sticky Notes..."
echo ""
echo "This will:"
echo "  1. Start Vite dev server (React frontend)"
echo "  2. Compile Rust backend"
echo "  3. Launch desktop app"
echo ""

npm run tauri:dev
