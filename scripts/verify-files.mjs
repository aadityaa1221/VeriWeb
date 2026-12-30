// Scan submitted files without printing credential contents or matching lines.
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, relative } from 'node:path'
import { scanSecrets } from '../packages/veriweb-core.mjs'
const root = fileURLToPath(new URL('..', import.meta.url))
const suspect = []
let checked = 0
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === '.git') continue
    const file = join(dir, entry.name)
    if (entry.isDirectory()) {
      await walk(file)
      continue
    }
    if (!entry.isFile()) continue
    checked++
    const text = await readFile(file, 'utf8')
    const scan = scanSecrets(text)
    if (
      scan.count ||
      scan.additional ||
      /-----BEGIN (?:EC |RSA |OPENSSH )?PRIVATE KEY-----/.test(text) ||
      /"d"\s*:\s*"[A-Za-z0-9_-]{36,}"/.test(text)
    )
      suspect.push(relative(root, file))
  }
}
await walk(root)
console.log(checked + ' files scanned. ' + suspect.length + ' credential or private-key candidates.')
if (suspect.length) {
  console.error(suspect.join('\n'))
  process.exitCode = 1
}
