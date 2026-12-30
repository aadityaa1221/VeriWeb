// Copy only public resources into three new folders. Do not publish a checkout's .git.
import { cp, mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { presets } from '../presets.js'
import { rawBundle, verifyAgentFacts } from '../packages/veriweb-core.mjs'
const root = fileURLToPath(new URL('..', import.meta.url))
const dest = resolve(process.argv[2] || join(root, 'dist'))
if (Object.values(presets).some((v) => !v.startsWith('https://')))
  throw Error('Configure three production HTTPS origins first.')
await mkdir(dest)
const publicFiles = [
  'index.html',
  'styles.css',
  'app.js',
  'mark.svg',
  'agent-manifest.json',
  'agent-mcp.json',
  'agent-facts.json',
  'links.json',
  '.well-known',
  '_headers',
  'bridge',
  'runtime',
  'site-actions.js',
  'site.js',
  'presets.js',
]
const names = ['veriweb', 'trust-demo-ok', 'trust-demo-risky']
for (const [i, name] of names.entries()) {
  const source = i ? join(root, 'demos', name) : root
  const target = join(dest, name)
  const read = async (file) => JSON.parse(await readFile(join(source, file), 'utf8'))
  const manifest = await read('agent-manifest.json')
  const path = manifest.networks[0].hocon
  const bundle = rawBundle({
    siteOrigin: Object.values(presets)[i],
    manifestText: manifest,
    networksByPath: { [path]: await read(path) },
    factsText: await read('agent-facts.json'),
  })
  if ((await verifyAgentFacts(bundle)) !== (i === 2 ? 'DIGEST_MISMATCH' : 'VERIFIED'))
    throw Error('Check signature for ' + name)
  await mkdir(target)
  const extra = [
    ['fonts', 'engraving.js', 'view.js', 'topology.js', 'packages'],
    ['catalog.js', 'packages'],
    [],
  ][i]
  for (const file of [...publicFiles, path, ...extra])
    await cp(join(source, file), join(target, file), { recursive: true })
  for (const file of ['LICENSE', 'NOTICE.md']) await cp(join(root, file), join(target, file))
  console.log(name, '→', Object.values(presets)[i], target)
}
