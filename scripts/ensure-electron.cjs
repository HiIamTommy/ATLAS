// Electron 45+ už binárku nestahuje při `npm install` (nemá postinstall), ale až při
// prvním `require('electron')`. electron-vite ale čte rovnou `path.txt` a bez něj
// spadne s chybou "Electron uninstall". Tenhle skript stažení vyvolá předem.
try {
  const exe = require('electron')
  console.log(`Electron připraven: ${exe}`)
} catch (err) {
  console.error('Stažení Electronu selhalo:', err instanceof Error ? err.message : err)
  process.exit(1)
}
