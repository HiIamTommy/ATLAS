#!/usr/bin/env node
/**
 * Stáhne lokální hlasové modely do složky models/ (do gitu nepatří).
 * Spuštění: npm run models
 *
 * - Whisper turbo (řeč na text, ~560 MB archiv)
 * - Piper cs_CZ-jirka-medium (text na řeč, ~70 MB)
 * - Silero VAD (detekce řeči pro hands-free, <1 MB)
 *
 * Modely publikuje projekt sherpa-onnx na GitHubu. Co už je stažené, se přeskočí.
 */
const { createWriteStream, existsSync, mkdirSync, rmSync } = require('node:fs')
const { join } = require('node:path')
const { Readable } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const { execFileSync } = require('node:child_process')

const BASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download'
const MODELS_DIR = join(__dirname, '..', 'models')

const models = [
  {
    name: 'Whisper turbo',
    url: `${BASE}/asr-models/sherpa-onnx-whisper-turbo.tar.bz2`,
    check: 'sherpa-onnx-whisper-turbo/turbo-tokens.txt'
  },
  {
    name: 'Piper cs_CZ-jirka-medium',
    url: `${BASE}/tts-models/vits-piper-cs_CZ-jirka-medium.tar.bz2`,
    check: 'vits-piper-cs_CZ-jirka-medium/tokens.txt'
  },
  {
    name: 'Silero VAD',
    url: `${BASE}/asr-models/silero_vad.onnx`,
    check: 'silero_vad.onnx'
  }
]

async function download(url, target) {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Stažení selhalo (${res.status}): ${url}`)
  const total = Number(res.headers.get('content-length')) || 0
  let done = 0
  let lastPct = -1
  const body = Readable.fromWeb(res.body)
  body.on('data', (chunk) => {
    done += chunk.length
    const pct = total ? Math.floor((done / total) * 100) : 0
    if (pct !== lastPct && pct % 10 === 0) {
      lastPct = pct
      process.stdout.write(`  ${pct} %\n`)
    }
  })
  await pipeline(body, createWriteStream(target))
}

function extract(archive) {
  // Windows 10+ má bsdtar v System32, ten umí .tar.bz2 bez dalších nástrojů.
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar'
  execFileSync(tar, ['-xjf', archive, '-C', MODELS_DIR], { stdio: 'inherit' })
}

async function main() {
  mkdirSync(MODELS_DIR, { recursive: true })
  for (const m of models) {
    if (existsSync(join(MODELS_DIR, m.check))) {
      console.log(`✓ ${m.name} už je stažený`)
      continue
    }
    const file = join(MODELS_DIR, m.url.split('/').pop())
    console.log(`↓ ${m.name}`)
    await download(m.url, file)
    if (file.endsWith('.tar.bz2')) {
      console.log('  rozbaluji…')
      extract(file)
      rmSync(file)
    }
    console.log(`✓ ${m.name}`)
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
