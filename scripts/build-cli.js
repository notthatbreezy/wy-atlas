#!/usr/bin/env node

import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'

function run(command, options = {}) {
  execSync(command, { stdio: 'inherit', ...options })
}

function main() {
  const repoRoot = process.cwd()
  const cliName = 'wy_notes_cli'
  const isWindows = process.platform === 'win32'
  const hostTriple = execSync('rustc -vV', { encoding: 'utf8' })
    .split('\n')
    .find(line => line.startsWith('host: '))
    ?.replace('host: ', '')
  if (!hostTriple) {
    throw new Error('Failed to resolve Rust host triple')
  }
  const msvcTriple = 'x86_64-pc-windows-msvc'
  const targetTriple = isWindows ? msvcTriple : hostTriple
  let buildTriple = targetTriple
  if (isWindows) {
    try {
      const installed = execSync('rustup target list --installed', {
        encoding: 'utf8',
      })
      if (!installed.includes(msvcTriple)) {
        buildTriple = hostTriple
      }
    } catch {
      buildTriple = hostTriple
    }
  }
  if (!targetTriple) {
    throw new Error('Failed to resolve Rust target triple')
  }
  const exeName = isWindows ? `${cliName}.exe` : cliName
  const bundledName = isWindows
    ? `${cliName}-${targetTriple}.exe`
    : `${cliName}-${targetTriple}`

  const tauriDir = path.join(repoRoot, 'src-tauri')
  const targetPath = isWindows
    ? path.join(tauriDir, 'target', buildTriple, 'release', exeName)
    : path.join(tauriDir, 'target', 'release', exeName)
  const binDir = path.join(tauriDir, 'bin')
  const binPath = path.join(binDir, bundledName)

  fs.mkdirSync(binDir, { recursive: true })

  if (!fs.existsSync(binPath)) {
    fs.writeFileSync(binPath, '')
  }
  if (isWindows) {
    const msvcPath = path.join(binDir, `${cliName}-${msvcTriple}.exe`)
    if (!fs.existsSync(msvcPath)) {
      fs.writeFileSync(msvcPath, '')
    }
  }

  const buildCommand = isWindows
    ? `cargo build --bin wy_notes_cli --release --target ${buildTriple}`
    : 'cargo build --bin wy_notes_cli --release'
  run(buildCommand, { cwd: tauriDir })

  if (!fs.existsSync(targetPath)) {
    throw new Error(`CLI binary not found at ${targetPath}`)
  }

  fs.copyFileSync(targetPath, binPath)
  console.log(`✅ CLI bundled at ${binPath}`)
}

main()
