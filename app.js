import {
  fetchSiteBundle,
  auditBundle,
  rawBundle,
  generateRemediation,
  redact,
  generateSigningKeyPair,
  signAgentFacts,
  verifyAgentFacts,
} from './packages/veriweb-core.mjs'
import { concise, bounded, scan, compare, refusal } from './packages/reports.mjs'
import { presets } from './presets.js'

export class Workbench {
  version = 0
  sequence = 0
  host = 'cloudflare'
  tab = 'home'
  notify = () => {}
  download = () => {}
  #key = null
  getAuditReport() {
    if (!this.audit) return refusal('Scan a public site first.')
    return { ...concise(this.audit), expectedVersion: this.version }
  }
  getNetworkGraph() {
    if (!this.audit) return refusal('Scan a public site first.')
    const { graph, summary } = this.audit
    return bounded({
      ok: true,
      peer_policy: summary.policy,
      allowed_peers: summary.allowed_peers,
      nodes: graph.nodes.map(({ id, name, kind, effect, url }) => ({ id, name, kind, effect, url })),
      edges: graph.edges,
      actions: summary.actions.map(({ name, effect, inferred }) => ({ name, effect, inferred })),
    })
  }
  scanUrl(args) {
    return scan(args)
  }
  compareSites(args) {
    return compare(args, this.audit)
  }
  loadPreset({ preset }) {
    if (!Object.hasOwn(presets, preset)) return refusal('Choose self, demo_ok or demo_risky.')
    return this.open(presets[preset])
  }
  async open(input, draft = false) {
    const seq = ++this.sequence
    const start = performance.now()
    try {
      const bundle = draft ? rawBundle(input) : await fetchSiteBundle(input)
      const audit = await auditBundle(bundle)
      const patches = generateRemediation(bundle, audit)
      if (seq !== this.sequence) return refusal('A newer scan took its place.')
      Object.assign(this, {
        bundle,
        audit,
        patches,
        version: this.version + 1,
        signed: null,
        elapsed: Math.round(performance.now() - start),
        scanned: new Date(),
      })
      this.#key = null
      this.notify('scan')
      return this.getAuditReport()
    } catch (error) {
      return refusal(
        error.message?.startsWith('Enter ') || error.message?.startsWith('Use a public')
          ? error.message
          : 'Unable to audit this bundle. Check the URL, JSON and browser access.',
      )
    }
  }
  generateFixBundle({ host }) {
    if (!this.audit) return refusal('Scan a public site first.')
    if (!['cloudflare', 'vercel', 'aws', 'nginx'].includes(host))
      return refusal('Choose cloudflare, vercel, aws or nginx.')
    this.host = host
    this.tab = 'studio'
    this.notify('fix')
    return bounded({
      ok: true,
      host,
      manifest: this.patches.manifest,
      cors: this.patches[host],
      steps: this.patches.steps,
    })
  }
  checkExportTrustCard({ publisherName, expectedVersion } = {}) {
    if (!this.audit?.digests.complete) return refusal('A complete manifest and all networks are required.')
    if (expectedVersion !== this.version)
      return refusal('The scan changed. Read the current report before signing.')
    if (
      typeof publisherName !== 'string' ||
      !publisherName.trim() ||
      publisherName.length > 80 ||
      redact(publisherName) !== publisherName ||
      /[\x00-\x1f]/.test(publisherName)
    )
      return refusal('Provide a public publisher name of 1–80 characters without secrets.')
    if (this.audit.checks.some((c) => ['F1', 'T6'].includes(c.code) && c.severity === 'fail'))
      return refusal('Remove suspected credentials before signing.')
    return {
      ok: true,
      publisherName: publisherName.trim(),
      origin: this.bundle.origin,
      digest: this.audit.digests.manifest,
      source: this.bundle.offline ? 'Offline draft' : 'Scanned public files',
      findings: this.audit.summary.fail + ' failed, ' + this.audit.summary.warn + ' warnings',
    }
  }
  async exportTrustCard(args) {
    const check = this.checkExportTrustCard(args)
    if (!check.ok) return check
    const bundle = this.bundle
    const { privateKey, publicKey } = await generateSigningKeyPair()
    const signed = await signAgentFacts(
      bundle,
      privateKey,
      await crypto.subtle.exportKey('jwk', publicKey),
      check,
    )
    const recheck = this.checkExportTrustCard(args)
    if (!recheck.ok) return recheck
    this.#key = privateKey
    this.signed = signed
    this.download('agent-facts.json', signed)
    this.notify('signed')
    return {
      ok: true,
      origin: check.origin,
      publisher: check.publisherName,
      issued_at: signed.issued_at,
      file: 'agent-facts.json',
    }
  }
  async backupKey() {
    if (!this.#key) return
    this.download('veriweb-private.jwk', await crypto.subtle.exportKey('jwk', this.#key))
  }
}
export class App {
  static page = new Workbench()
}

if (typeof window !== 'undefined') {
  import('./view.js').then(({ mount }) => mount(App.page, presets, verifyAgentFacts))
}
