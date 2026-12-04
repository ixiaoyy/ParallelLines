import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

// Budget the module entry, all HTML modulepreloads, and linked styles together.
// This is a build-size check, not a browser rendering or CDN timing test.
const dist = process.argv[2] ?? 'dist-desk'
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const assets = new Set()
let foundEntry = false
for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
  const isEntry = tag.startsWith('<script') && /\btype="module"/.test(tag)
  const isDependency = tag.startsWith('<link') && /\brel="(?:stylesheet|modulepreload)"/.test(tag)
  if (!isEntry && !isDependency) continue
  const url = tag.match(/\b(?:href|src)="([^"]+)"/)?.[1]
  const asset = url?.match(/(?:^|\/)assets\/([\w.-]+\.(?:js|css))$/)?.[1]
  if (!asset) throw new Error('Unexpected Desk entry asset in index.html')
  assets.add(asset)
  foundEntry ||= isEntry
}
if (!foundEntry) throw new Error('No Desk module entry found in index.html')

const totals = { js: 0, css: 0 }
for (const asset of assets) {
  const bytes = gzipSync(readFileSync(join(dist, 'assets', asset))).length
  totals[asset.endsWith('.js') ? 'js' : 'css'] += bytes
}
const total = totals.js + totals.css
const kib = bytes => (bytes / 1024).toFixed(1)
console.log(`Desk initial assets (gzip): ${kib(totals.js)} KiB JS + ${kib(totals.css)} KiB CSS = ${kib(total)} KiB`)
const budget = process.argv[3] === '--report-only' ? Infinity : 300 * 1024
if (total > budget) {
  console.error(`Desk initial assets exceed the ${kib(budget)} KiB release budget. Defer noncritical code or explain and review any budget change.`)
  process.exitCode = 1
}
