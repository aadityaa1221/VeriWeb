import { readFile } from 'node:fs/promises'
import { presets } from '../presets.js'
import { rawBundle } from '../packages/veriweb-core.mjs'
const dirs = ['', 'demos/trust-demo-ok/', 'demos/trust-demo-risky/']
export async function fixtureFetch(address, options) {
  const url = new URL(address)
  const index = Object.values(presets).indexOf(url.origin + '/')
  if (index < 0 || options.credentials !== 'omit') throw Error('Unexpected fetch')
  try {
    const file = new URL('../' + dirs[index] + url.pathname.slice(1), import.meta.url)
    return new Response(await readFile(file), {
      headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}
export async function sample(which = 'self') {
  const siteOrigin = presets[which]
  const get = async (path) => (await fixtureFetch(new URL(path, siteOrigin), { credentials: 'omit' })).json()
  const manifestText = await get('agent-manifest.json')
  const path = manifestText.networks[0].hocon
  const network = await get(path)
  const options = {
    siteOrigin,
    manifestText,
    networksByPath: { [path]: network },
    linksText: await get('links.json'),
    factsText: await get('agent-facts.json'),
  }
  return { options, network, manifest: manifestText, bundle: () => rawBundle(options) }
}
