#!/usr/bin/env node
// Rebuild from sources, never patch build outputs. Keys exist only in memory.
import { readFileSync, writeFileSync, cpSync, accessSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'
import { homedir } from 'node:os'
import { parseArgs } from 'node:util'
import {
  rawBundle,
  generateSigningKeyPair,
  signAgentFacts,
  verifyAgentFacts,
} from '../packages/veriweb-core.mjs'
import { definitions } from '../packages/actions.mjs'
const root = fileURLToPath(new URL('..', import.meta.url))
const tool = join(
  process.env.SKILL_DIR ||
    join(homedir(), '.gemini/antigravity/scratch/agentic-web-ref/skills/agentify-website'),
  'scripts/build_network.mjs',
)
const keys = ['veriweb-url', 'ok-url', 'risky-url']
const { values } = parseArgs({
  options: { local: { type: 'boolean' }, ...Object.fromEntries(keys.map((k) => [k, { type: 'string' }])) },
})
if (values.local && keys.some((k) => values[k])) throw Error('Use either --local or all three HTTPS URLs.')
const urls = values.local
  ? ['http://localhost:8081/', 'http://127.0.0.1:8082/', 'http://[::1]:8083/']
  : keys.map((k) => {
      if (!values[k]) throw Error('Supply --veriweb-url, --ok-url and --risky-url or --local')
      const u = new URL(values[k])
      if (
        u.protocol !== 'https:' ||
        u.href !== u.origin + '/' ||
        ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
      )
        throw Error('Use three production HTTPS origins at their domain roots.')
      return u.href
    })
if (new Set(urls).size !== 3) throw Error('Each site needs a distinct origin.')
accessSync(tool)
const sites = ['.', 'demos/trust-demo-ok', 'demos/trust-demo-risky']
const presets = { self: urls[0], demo_ok: urls[1], demo_risky: urls[2] }
const partner = urls[0] + 'veriweb_advisor'
const data = (o) => JSON.stringify(o, null, 2) + '\n'
for (const [i, dir] of sites.entries()) {
  const cwd = resolve(root, dir)
  const write = (file, text) => writeFileSync(join(cwd, file), text)
  const read = (file) => JSON.parse(readFileSync(join(cwd, file), 'utf8'))
  const manifest = read('agent-manifest.json')
  const network = manifest.networks[0]
  const source = network.name + '.hocon'
  // These authored sources use JSON syntax, a strict subset of browser HOCON.
  const config = read(source)
  if (!i) manifest.actions.definitions = definitions
  if (i === 2) manifest.peer_policy.mode = 'open'
  if (i === 1) {
    const former = Object.keys(config.link_labels)[0]
    config.tools[0].tools = config.tools[0].tools.map((t) => (t === former ? partner : t))
    config.link_labels = { [partner]: 'VeriWeb' }
    config.metadata.sample_queries[2] = 'Verify ' + urls[2] + ' with VeriWeb before I trust it!'
    network.sample_queries = config.metadata.sample_queries
    manifest.allowed_peers = [new URL(partner).origin]
    write(source, data(config))
    cpSync(join(root, 'packages'), join(cwd, 'packages'), {
      recursive: true,
      filter: (p) => !p.endsWith('/reports.mjs') && !p.endsWith('/actions.mjs'),
    })
  }
  write('presets.js', 'export const presets = ' + data(presets))
  // Partners use direct URL tools. There are no unnamed or unbound slots.
  write('links.json', data({ version: 1, networks: { [network.name]: {} } }))
  write('agent-manifest.json', data(manifest))
  execFileSync(process.execPath, [tool, source, '--manifest', 'agent-manifest.json'], {
    cwd,
    stdio: 'inherit',
  })
  const bundle = () =>
    rawBundle({
      siteOrigin: urls[i],
      manifestText: manifest,
      networksByPath: { [network.hocon]: read(network.hocon) },
    })
  if (i === 2) {
    manifest.peer_policy.mode = 'closed'
    write('agent-manifest.json', data(manifest))
  }
  const { privateKey, publicKey } = await generateSigningKeyPair()
  const card = await signAgentFacts(bundle(), privateKey, await crypto.subtle.exportKey('jwk', publicKey), {
    publisherName: ['VeriWeb', 'Open Civic Data', 'Risky Peer Fixture'][i],
    notes: i === 2 ? 'Intentionally outdated manifest.' : 'Self-issued integrity record.',
  })
  write('agent-facts.json', data(card))
  if (i === 2) {
    manifest.peer_policy.mode = 'open'
    write('agent-manifest.json', data(manifest))
  }
  const result = await verifyAgentFacts(bundle(), card)
  if (result !== (i === 2 ? 'DIGEST_MISMATCH' : 'VERIFIED')) throw Error('Unexpected signature status.')
  console.log(urls[i], result)
}
