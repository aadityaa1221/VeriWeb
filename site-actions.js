import { App } from './app.js'
import { presets } from './presets.js'
import { publicTarget } from './packages/veriweb-core.mjs'
import { definitions } from './packages/actions.mjs'

export function registerActions(actions) {
  const page = App.page
  // Browser actions remain reads. Before any assistant-initiated contact
  // with another origin, use the runtime's separate peer consent card.
  async function withOrigins(urls, run) {
    const origins = new Set()
    try {
      const local = Object.values(presets).map((url) => new URL(url).origin)
      for (const value of urls) if (value) origins.add(new URL(publicTarget(value, local)).origin)
    } catch {
      return { ok: false, reason: 'Provide public HTTPS URLs or configured local demos.' }
    }
    for (const origin of origins) {
      if (page.requestOrigin && !(await page.requestOrigin(origin)))
        return { ok: false, reason: 'Visitor declined external contact. Nothing was fetched.' }
    }
    return run()
  }
  const handlers = {
    scan_url: (args) => withOrigins([args.url], () => page.scanUrl(args)),
    compare_sites: (args) => withOrigins([args.urlA, args.urlB], () => page.compareSites(args)),
    get_audit_report: () => page.getAuditReport(),
    get_network_graph: () => page.getNetworkGraph(),
    load_preset: (args) => withOrigins([presets[args.preset]], () => page.loadPreset(args)),
    generate_fix_bundle: (args) => page.generateFixBundle(args),
    export_trust_card: (args) => page.exportTrustCard(args),
  }
  for (const [name, execute] of Object.entries(handlers))
    actions.register({ name, ...definitions[name], execute })
}
