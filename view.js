import { imprint } from './engraving.js'
import { renderGraph } from './topology.js'
const $ = (id) => document.getElementById(id)
const all = (selector) => [...document.querySelectorAll(selector)]
const paths = {
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2Q3 12 12 22Q21 12 12 2Z',
  shield: 'M12 2 21 6v6q0 6-9 10-9-4-9-10V6Z M8 12l3 3 5-6',
  moon: 'M21 13A9 9 0 1 1 11 3q-2 10 10 10Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  scan: 'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M2 12h20',
  report: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',
  close: 'M5 5l14 14M19 5L5 19',
  network: 'M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4H5v4m7-4h7v4',
  wrench: 'M14 6l4 4 4-4a6 6 0 0 1-8 8l-7 7a2.8 2.8 0 0 1-4-4l7-7a6 6 0 0 1 8-8Z',
  terminal: 'M2 4h20v16H2zM6 9l3 3-3 3m6 0h5',
  compare: 'M3 7h17l-4-4m5 14H4l4 4',
  download: 'M12 2v13m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
  pass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 12l3 3 5-6',
  fail: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 8l8 8M16 8l-8 8',
  warn: 'M12 3 1 21h22ZM12 9v5m0 3v.1',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.2',
  pen: 'm3 21 1-5L17 3a3 3 0 0 1 4 4L8 20ZM14 6l4 4',
  down: 'm6 9 6 6 6-6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
}
const svg = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
const icon = (name, cls = '') => `<i data-icon="${name}" class="${cls}">${svg(name)}</i>`
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const pretty = (value) => JSON.stringify(value, null, 2)
const labels = {
  VERIFIED: 'Verified',
  UNSIGNED: 'Unsigned',
  ORIGIN_MISMATCH: 'Wrong origin',
  INVALID_SIGNATURE: 'Invalid signature',
  DIGEST_MISMATCH: 'Digest mismatch',
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
let toastTimer
function toast(text) {
  $('toast').textContent = text
  clearTimeout(toastTimer)
  if (!text) return
  toastTimer = setTimeout(() => ($('toast').textContent = ''), 2700)
}
function download(file, data) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([pretty(data) + '\n'], { type: 'application/json' }))
  link.download = file
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1500)
}
const toneOf = (status) => (status === 'VERIFIED' ? 'pass' : status === 'UNSIGNED' ? 'warn' : 'fail')
function metricView(a) {
  const { grade, score, summary: s, trustStatus: t, conformance: c } = a
  const tone = toneOf(t)
  const files = a.checks.slice(0, 21)
  const detail = {
    VERIFIED: 'ECDSA P-256',
    UNSIGNED: 'No readable card',
    ORIGIN_MISMATCH: 'The signed site differs',
    INVALID_SIGNATURE: 'Check agent-facts.json',
    DIGEST_MISMATCH: 'Files differ from the signed copy',
  }
  $('metrics').innerHTML = `
    <div class="metric"><div class="ring ${score < 60 ? 'fail' : score < 90 ? 'warn' : 'pass'}">
      <svg aria-hidden="true" viewBox="0 0 100 100" fill="none" stroke-width="5">
        <circle cx="50" cy="50" r="46" stroke="var(--line)"/>
        <circle cx="50" cy="50" r="46" stroke="currentColor" pathLength="100" stroke-linecap="round" stroke-dasharray="${score} 100"/>
      </svg>${grade}</div>
      <div><div class="label">Trust score</div><b>${score}<span> / 100</span></b></div>
    </div>
    <div class="metric" data-signature="${tone}"><div class="label">Card signature</div>
      <strong class="${tone}">${icon(tone === 'pass' ? 'shield' : tone)}${labels[t]}</strong><small>${detail[t]}</small>
    </div>
    <div class="metric"><div class="label">File conformance</div>
      <strong class="badge ${c.toLowerCase()}">${c}</strong>
      <small>${files.filter((f) => f.severity === 'pass').length} of 21 checks passed</small>
    </div>
    <div class="metric"><div class="label">Peer policy</div><strong>${esc(cap(s.policy))}</strong>
      <small>${s.policy === 'open' ? 'Unrestricted by default' : s.allowed_peers.length + ' allowed ' + (s.allowed_peers.length === 1 ? 'origin' : 'origins')}</small>
    </div>`
}
function renderCard(a, host) {
  const hash = a.digests.manifest
  const engraving = imprint(hash)
  const short = engraving ? hash.slice(0, 8) + '…' + hash.slice(-8) : ''
  const { agents, tools, policy } = a.summary
  const tone = toneOf(a.trustStatus)
  $('engraving').innerHTML = engraving
  $('imprint').hidden = !engraving
  $('imprint').dataset.status = tone
  $('short-hash').textContent = short
  $('card').innerHTML = `<div class="certificate" data-status="${tone}">
    <div class="document-face">
      <div class="issuer row"><img src="mark.svg" width="20" height="20" alt="">VeriWeb</div>
      <strong>${esc(host)}</strong>
      <div>${agents} agent${agents === 1 ? '' : 's'} · ${tools} tool${tools === 1 ? '' : 's'} · ${esc(policy)} policy</div>
    </div>
    <div class="stamp">${engraving ? '<svg viewBox="-112 -112 224 224" aria-hidden="true"><use href="#manifest-plate"/></svg>' : ''}
      <b aria-label="Grade ${a.grade}">${a.grade}</b></div>
    <div class="card-result row">${icon(tone === 'pass' ? 'shield' : tone)}${labels[a.trustStatus]}<code class="push">${short}</code></div>
  </div>`
}
const titles = [
  'Site URL',
  'HTTPS transport',
  'Public agent manifest',
  'Manifest CORS',
  'Network declarations',
  'Default model router',
  'Peer policy declaration',
  'Link bindings',
  'Network availability',
  'Network CORS',
  'Network syntax',
  'Resolved network data',
  'Unique agent names',
  'Front agent',
  'Agent instructions',
  'Tool references',
  'Peer network URLs',
  'Grounded capabilities',
  'Private context rules',
  'Coded tool bundle',
  'Public file secrets',
]
export function mount(page, presets, verify) {
  all('[data-icon]').forEach((i) => (i.innerHTML = svg(i.dataset.icon)))
  let filter = 'all',
    patch = 'manifest'
  page.download = download
  const tabs = all('#tabs button')
  function tab(name) {
    if (page.tab !== name) toast('')
    page.tab = name
    tabs.forEach((b) => {
      const id = b.getAttribute('aria-controls')
      $(id).hidden = id !== name
      b.setAttribute('aria-selected', id === name)
      b.tabIndex = id === name ? 0 : -1
    })
    $('target').hidden = name === 'workbench'
    if (name === 'graph' && page.audit) renderGraph(page.audit.graph)
  }
  tabs.forEach((b, i) => {
    b.onclick = () => tab(b.getAttribute('aria-controls'))
    b.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      const next =
        tabs[e.key === 'Home' ? 0 : e.key === 'End' ? 3 : (i + (e.key === 'ArrowRight' ? 1 : 3)) % 4]
      next.click()
      next.focus()
    }
  })
  window.matchMedia('(max-width: 880px)').addEventListener('change', () => {
    if (page.tab === 'graph' && page.audit) renderGraph(page.audit.graph)
  })
  $('guide').onclick = () => $('docs').showModal()
  $('theme').onclick = () => {
    const dark = document.documentElement.classList.toggle('dark')
    $('theme').innerHTML = icon(dark ? 'sun' : 'moon')
    $('theme').setAttribute('aria-pressed', dark)
  }
  function checks() {
    const a = page.audit
    const groups = { all: 'All', pass: 'Passed', warn: 'Warnings', fail: 'Failed' }
    if (a.summary.info) groups.info = 'Info'
    $('filters').innerHTML = Object.entries(groups)
      .map(
        ([k, v]) =>
          `<button data-filter="${k}" aria-pressed="${filter === k}">${v}<span>${k === 'all' ? a.checks.length : a.summary[k]}</span></button>`,
      )
      .join('')
    const q = $('search').value.trim().toLowerCase()
    $('checks').innerHTML =
      a.checks
        .map((c, i) => {
          const title = titles[i] || c.title
          if (
            (filter !== 'all' && c.severity !== filter) ||
            ![c.id, c.code, title, c.title, c.evidence].join(' ').toLowerCase().includes(q)
          )
            return ''
          const status = { pass: 'Passed', warn: 'Warning', fail: 'Failed', info: 'Info' }[c.severity]
          return `<details><summary><code>${esc(c.code)}</code><span>${esc(title)}</span><span class="check-state ${c.severity}">${icon(c.severity)}${status}</span>${icon('down')}</summary>
        <div class="checkinfo"><b class="${c.severity}">${cap(c.severity)}</b> · <code>${c.id}</code>
        <p>${esc(c.title)}</p><p>${esc(c.evidence)}</p>
        ${['fail', 'warn'].includes(c.severity) ? '<p><b>Fix</b> · ' + esc(c.fixHint) + '</p>' : ''}
        ${c.specUrl ? '<a target="_blank" rel="noreferrer" href="' + esc(c.specUrl) + '">' + esc(c.spec) + '</a>' : esc(c.spec)}</div></details>`
        })
        .join('') || '<p>No matching checks</p>'
  }
  $('find').onclick = () => {
    $('search').hidden = !$('search').hidden
    $('find').setAttribute('aria-expanded', !$('search').hidden)
    $('search').value = ''
    checks()
    if (!$('search').hidden) $('search').focus()
  }
  $('search').oninput = checks
  $('filters').onclick = (e) => {
    const b = e.target.closest('button')
    if (b) {
      filter = b.dataset.filter
      checks()
      $('filters').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
    }
  }
  $('embed').onclick = () => {
    $('snippet').hidden = !$('snippet').hidden
    $('embed').setAttribute('aria-expanded', !$('snippet').hidden)
  }
  const patches = {
    manifest: 'Manifest',
    cloudflare: '_headers',
    vercel: 'vercel.json',
    aws: 'S3 CORS',
    cloudfront: 'CloudFront',
    nginx: 'Nginx',
    links: 'links.json',
  }
  function renderPatch() {
    $('patch-tabs').innerHTML = Object.entries(patches)
      .map(([k, v]) => `<button aria-pressed="${k === patch}" data-patch="${k}">${v}</button>`)
      .join('')
    $('patch').textContent = page.patches[patch]
    $('patch-help').textContent =
      {
        manifest:
          'Merge these fields into agent-manifest.json after reviewing each origin. Rebuild and sign again after edits.',
        links:
          'Direct peer calls belong in tools and link_labels. Use links.json only for existing bindings.',
        cloudfront: 'Use this CorsConfig in a response headers policy and attach it to your distribution.',
        cloudflare: 'Save as _headers at your Cloudflare Pages or Netlify site root.',
      }[patch] || 'Apply only to public static files, then check the headers from another origin.'
  }
  $('patch-tabs').onclick = (e) => {
    if (e.target.dataset.patch) {
      patch = e.target.dataset.patch
      renderPatch()
      $('patch-tabs').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
    }
  }
  function render() {
    const { audit: a, bundle } = page,
      host = new URL(a.base).host
    $('url').value = a.base
    $('host').textContent = host
    $('timing').textContent = a.offline
      ? 'Offline draft'
      : 'Scanned ' +
        page.scanned.toLocaleTimeString([], {
          hourCycle: 'h23',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) +
        ' · ' +
        page.elapsed +
        ' ms'
    $('notice').textContent = a.digests.complete
      ? ''
      : a.offline
        ? 'Incomplete draft. Check the manifest and each network file in Agent workbench.'
        : 'Incomplete scan. Check file access and CORS, or paste the JSON in Agent workbench.'
    all('[data-preset]').forEach((b) =>
      b.setAttribute('aria-pressed', !a.offline && presets[b.dataset.preset] === a.base),
    )
    filter = a.summary.fail ? 'fail' : 'all'
    $('search').value = ''
    metricView(a)
    checks()
    renderCard(a, host)
    $('embedtext').textContent =
      `<script type="module" src="${presets.self}packages/veriweb-trust-card.js"></script>
<veriweb-trust-card site="${esc(a.base)}"
  verify-url="${presets.self}"></veriweb-trust-card>`
    $('digests').innerHTML = [
      ['agent-manifest.json', a.digests.manifest],
      ...Object.entries(a.digests.networks),
    ]
      .map(
        ([name, hash], i) =>
          `<div class="digest"><div class="row">${esc(name)}${hash ? '<button class="plain push" aria-label="Copy digest" data-copy="hash' + i + '">' + icon('copy') + '</button>' : ''}</div><code id="hash${i}">${esc(hash || 'Unavailable')}</code></div>`,
      )
      .join('')
    $('files').innerHTML = bundle.files
      .map(
        (f) =>
          `<p>${esc(f.path)}<br>${bundle.offline ? 'Offline' : esc([f.status || f.error, f.contentType, f.latencyMs + ' ms', 'redirect ' + f.redirect].filter(Boolean).join(' · '))}</p>`,
      )
      .join('')
    $('plan').innerHTML =
      page.patches.steps.map((t) => '<p>' + esc(t) + '</p>').join('') ||
      '<p>No warnings or failures. Review your hosting configuration below.</p>'
    patch = 'manifest'
    renderPatch()
    for (const id of ['signed-text', 'verdict', 'sign-status', 'diff']) $(id).textContent = ''
    $('signed').hidden = true
    if (page.tab === 'graph') renderGraph(a.graph)
  }
  page.notify = (event) => {
    if (event === 'scan') render()
    if (event === 'fix') {
      patch = page.host
      renderPatch()
      tab('studio')
    }
    if (event === 'signed') {
      $('signed-text').textContent = pretty(page.signed)
      $('signed').hidden = false
      $('sign-status').textContent = 'Signed and downloaded. Publish the file at the scanned origin.'
      toast('Signed card downloaded')
    }
  }
  let currentRequest
  async function open(target, preset = false) {
    $('scan').disabled = true
    $('notice').textContent = ''
    $('scanner').setAttribute('aria-busy', 'true')
    $('scan').innerHTML = 'Scanning…'
    const request = preset ? page.loadPreset({ preset: target }) : page.open(target)
    currentRequest = request
    const result = await request
    if (request !== currentRequest) return
    $('scanner').setAttribute('aria-busy', 'false')
    $('scan').disabled = false
    $('scan').innerHTML = icon('scan') + 'Scan site'
    if (!result.ok) $('notice').textContent = result.reason
    else tab('home')
  }
  $('scanner').onsubmit = (e) => {
    e.preventDefault()
    open($('url').value.trim())
  }
  all('[data-preset]').forEach((b) => (b.onclick = () => open(b.dataset.preset, true)))
  $('clean').onclick = async () => {
    await open('demo_ok', true)
    $('tabs').scrollIntoView({ block: 'start' })
  }
  $('compare').onclick = () => {
    $('second').value = page.audit?.base === presets.demo_risky ? presets.demo_ok : presets.demo_risky
    $('diff').replaceChildren()
    $('comparison').showModal()
  }
  $('pair').onsubmit = async (e) => {
    e.preventDefault()
    $('diff').textContent = 'Comparing…'
    const d = await page.compareSites({ urlB: $('second').value })
    if (!d.ok) {
      $('diff').textContent = d.reason
      return
    }
    const rows = [
      ['trustStatus', 'Card signature'],
      ['score', 'Trust score'],
      ['grade', 'Grade'],
      ['conformance', 'File conformance'],
      ['policy', 'Peer policy'],
      ['allowed_peers', 'Allowed peers'],
      ['tools', 'Tools'],
      ['findings', 'Findings'],
    ]
    function cell(site, key) {
      const value = site[key]
      if (key === 'trustStatus') return `<td class="${toneOf(value)}">${esc(labels[value] || value)}</td>`
      if (key === 'policy') return `<td>${esc(cap(value))}</td>`
      return `<td>${esc(Array.isArray(value) ? value.join(', ') || '—' : value)}</td>`
    }
    $('diff').innerHTML = `<table aria-label="Compared site results">
      <thead><tr><th scope="col">Origin</th><th scope="col">${esc(d.left.origin)}</th><th scope="col">${esc(d.right.origin)}</th></tr></thead>
      <tbody>${rows.map(([key, name]) => `<tr><th scope="row">${name}</th>${cell(d.left, key)}${cell(d.right, key)}</tr>`).join('')}</tbody>
    </table>`
  }
  $('export').onclick = () => page.audit && download('veriweb-report.json', page.audit)
  document.addEventListener('click', async (e) => {
    const id = e.target.closest('[data-copy]')?.dataset.copy
    if (!id) return
    try {
      await navigator.clipboard.writeText($(id).textContent)
      toast('Copied to clipboard')
    } catch {
      toast('Select the text and copy manually.')
    }
  })
  $('sign').onsubmit = async (e) => {
    e.preventDefault()
    const args = { publisherName: $('publisher').value, expectedVersion: page.version }
    const status = $('sign-status')
    try {
      const { AssistantMount } = await import('./site.js')
      const item = {
        action: 'export_trust_card',
        effect: 'irreversible',
        origin: location.origin,
        arguments: args,
      }
      if (!(await AssistantMount.review([item]))) {
        status.textContent = 'Export declined.'
        return
      }
      const result = await page.exportTrustCard(args)
      if (!result.ok) status.textContent = result.reason
    } catch (error) {
      status.textContent = error.message
    }
  }
  $('backup').onclick = () => {
    if (
      confirm(
        'This private key lets anyone sign as this publisher. Save it only in secure storage. Download the private JWK?',
      )
    )
      page.backupKey()
  }
  $('download-facts').onclick = () => download('agent-facts.json', page.signed)
  $('facts-file').onchange = async (e) => {
    if (e.target.files.length) $('custom').value = await e.target.files[0].text()
  }
  $('verify').onsubmit = async (e) => {
    e.preventDefault()
    try {
      const card = JSON.parse($('custom').value)
      const result = await verify(page.bundle, card)
      $('verdict').textContent = result
      $('verdict').className = result === 'VERIFIED' ? 'pass' : 'fail'
    } catch {
      $('verdict').textContent = 'Paste a valid JSON object.'
    }
  }
  $('origin').value = location.origin
  $('upload').onchange = async (e) => {
    try {
      const files = {}
      for (const f of e.target.files) {
        const id = { 'agent-manifest.json': 'manifest', 'links.json': 'links', 'agent-facts.json': 'facts' }[
          f.name
        ]
        if (id) $(id).value = await f.text()
        else files[f.name] = JSON.parse(await f.text())
      }
      if (Object.keys(files).length) $('networks').value = pretty(files)
      $('draft-status').textContent = ''
    } catch {
      $('draft-status').textContent = 'A selected network is invalid JSON.'
    }
  }
  $('draft').onsubmit = async (e) => {
    e.preventDefault()
    try {
      const m = JSON.parse($('manifest').value),
        n = JSON.parse($('networks').value)
      const result = await page.open(
        {
          siteOrigin: $('origin').value,
          manifestText: m,
          networksByPath: Array.isArray(n?.tools) ? { [m.networks?.[0]?.hocon]: n } : n,
          linksText: $('links').value || null,
          factsText: $('facts').value || null,
        },
        true,
      )
      if (!result.ok) throw Error()
      tab('home')
      $('tabs').scrollIntoView({ block: 'start' })
      $('tab-home').focus({ preventScroll: true })
      $('draft-status').textContent = 'Draft loaded'
    } catch {
      $('draft-status').textContent = 'Check the site URL and JSON syntax.'
    }
  }
  tab('home')
  const target = new URL(location.href).searchParams.get('site')
  open(target || new URL('./', location.href).href)
}
