import { fetchSiteBundle, auditBundle } from './veriweb-core.mjs'
class TrustCard extends HTMLElement {
  static observedAttributes = ['site', 'verify-url']
  #run = 0
  constructor() {
    super()
    this.attachShadow({ mode: 'open' })
  }
  connectedCallback() {
    this.update()
  }
  attributeChangedCallback() {
    if (this.isConnected) this.update()
  }
  async update() {
    const run = ++this.#run
    const frame = document.createElement('section')
    frame.setAttribute('aria-live', 'polite')
    const style = document.createElement('style')
    style.textContent = `
      :host{display:block;font:14px/20px var(--veriweb-font,system-ui,sans-serif);color:var(--veriweb-text,#1b2321)}
      section{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;border:1px solid var(--veriweb-line,#dce1de);background:var(--veriweb-paper,#fff);padding:16px;border-radius:12px}
      strong{font-size:16px;font-weight:500;flex-basis:100%;overflow-wrap:anywhere}
      b{padding:2px 8px;font-size:13px;font-weight:500;background:#e4f2ec;color:#075841;border-radius:4px}
      .bad{background:#fbe9e7;color:#962934}.warn{background:#faf0d9;color:#764905}
      a{color:var(--veriweb-link,#006657);text-underline-offset:4px;white-space:nowrap}
      span{overflow-wrap:anywhere}
      code{flex:1;white-space:nowrap;font:12px/16px var(--veriweb-mono,monospace)}
      footer{width:100%;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding-top:12px;margin-top:4px;border-top:1px solid var(--veriweb-line,#dce1de)}`
    this.shadowRoot.replaceChildren(style, frame)
    frame.textContent = 'Verifying agent site…'
    const add = (tag, value, cls = '') => {
      const node = document.createElement(tag)
      node.className = cls
      node.textContent = value
      frame.append(node)
      return node
    }
    try {
      const target = new URL(this.getAttribute('site') || './', document.baseURI)
      const dest = new URL(this.getAttribute('verify-url') || '../', import.meta.url)
      if (!['http:', 'https:'].includes(dest.protocol)) throw Error()
      const a = await auditBundle(await fetchSiteBundle(target.href))
      if (this.#run !== run) return
      frame.replaceChildren()
      add('strong', 'VeriWeb · ' + target.host)
      if (!a.digests.complete) add('span', 'Incomplete scan. Check connectivity, JSON and CORS.')
      else {
        add('b', a.conformance, a.conformance === 'PASS' ? '' : a.conformance === 'FAIL' ? 'bad' : 'warn')
        add('span', 'Grade ' + a.grade)
        const verified = a.trustStatus === 'VERIFIED',
          unsigned = a.trustStatus === 'UNSIGNED'
        add(
          'b',
          verified ? 'Signed & Verified' : unsigned ? 'Unsigned' : 'Tampered',
          verified ? '' : unsigned ? 'warn' : 'bad',
        ).title = a.trustStatus
        add('span', 'Policy · ' + a.summary.policy)
      }
      dest.searchParams.set('site', a.base)
      const footer = add('footer', '')
      const digest = a.digests.manifest
      if (digest) {
        const fingerprint = document.createElement('code')
        fingerprint.textContent = digest.slice(0, 8) + '…' + digest.slice(-8)
        fingerprint.title = 'Manifest SHA-256 ' + digest
        footer.append(fingerprint)
      }
      const link = document.createElement('a')
      link.textContent = 'View full scan'
      footer.append(link)
      link.href = dest.href
      link.rel = 'noopener noreferrer'
      link.target = '_blank'
    } catch {
      frame.textContent = 'Verification unavailable. Check the site URL, CORS or network.'
    }
  }
}
if (!customElements.get('veriweb-trust-card')) customElements.define('veriweb-trust-card', TrustCard)
