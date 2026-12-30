// VeriWeb • MIT. Pure ES modules, Web Crypto and Fetch. No assistant or DOM.
import { Criteria } from './rules/criteria.mjs'
import { ManifestRules } from './rules/manifest_rules.mjs'
import { NetworkRules } from './rules/network_rules.mjs'
import { ActionCatalog } from './rules/action_catalog.mjs'
import { SecretScan } from './rules/secret_scan.mjs'
import { PublicFetch } from './rules/browser.mjs'
import { parseHocon } from './rules/hocon.js'

const obj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const list = (x) => (Array.isArray(x) ? x : [])
const str = (x) => (typeof x === 'string' ? x : '')
const json = (value) => JSON.stringify(value, null, 2)
const extraSecrets =
  /\b(?:AKIA[A-Z0-9]{16}|Bearer\s+[\w.+~/-]{16,}=*|sk-[\w-]{16,}|otk_[\w-]{12,}|AIza[\w-]{25,}|AQ\.[\w-]{20,})/gi
export function redact(value) {
  let text = String(value).replace(extraSecrets, '[redacted]')
  for (const { pattern } of SecretScan.PATTERNS) text = text.replace(pattern, '[redacted]')
  return text
}
function clean(value) {
  return JSON.parse(redact(JSON.stringify(value)))
}
export function scanSecrets(text) {
  const official = SecretScan.scan(text)
  return {
    count: official.length,
    sensitive: official.some((item) => !item.firebase),
    additional: (String(text).match(extraSecrets) || []).length,
    masked: redact(text),
  }
}
const MAX = 2_000_000
function parse(text, network = false) {
  if (!text || text.length > MAX) return null
  try {
    let result
    try {
      result = JSON.parse(text)
    } catch {
      if (!network || text.includes('__proto__')) return null
      result = parseHocon(text)
    }
    if (!obj(result) || (network && !text.trim())) return null
    function validate(x, level) {
      if (level > 64) throw Error()
      if (x && typeof x === 'object') {
        for (const [key, v] of Object.entries(x)) {
          if (key === '__proto__') throw Error()
          validate(v, level + 1)
        }
      } else if (typeof x === 'number' && !Number.isFinite(x)) throw Error()
    }
    validate(result, 0)
    return result
  } catch {
    return null
  }
}

export function siteURL(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw Error('Enter a full URL, including https:// or a local http:// address.')
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    redact(decodeURIComponent(url.href)) !== decodeURIComponent(url.href)
  )
    throw Error('Use a public HTTP(S) URL without credentials, query or fragment.')
  return url
}
async function readText(response) {
  if (Number(response.headers?.get('content-length')) > MAX) throw RangeError()
  if (!response.body?.getReader) {
    const text = await response.text()
    if (text.length > MAX) throw RangeError()
    return text
  }
  const reader = response.body.getReader(),
    decoder = new TextDecoder()
  let text = '',
    bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    if ((bytes += value.byteLength) > MAX) {
      await reader.cancel()
      throw RangeError()
    }
    text += decoder.decode(value, { stream: true })
  }
}
const extraFiles = ['.well-known/nsdeploy.json', 'links.json', 'agent-mcp.json', 'agent-facts.json']
export async function fetchSiteBundle(
  inputUrl,
  { fetchImpl = globalThis.fetch, timeoutMs = 7500, publicOnly = false } = {},
) {
  const input = siteURL(inputUrl)
  const load = async (base, path) => {
    const start = performance.now()
    const record = {
      path,
      status: 0,
      text: '',
      contentType: '',
      redirect: 'none',
      corsFailure: false,
      cors: null,
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const url = siteURL(new URL(path, base))
      if (url.protocol !== 'https:' && !PublicFetch.isLoopback(url))
        throw Error('HTTPS required outside loopback')
      if (url.origin !== input.origin && !isPublicHost(url)) throw Error('Invalid network host')
      if (publicOnly && (url.origin !== input.origin || (!PublicFetch.isLoopback(url) && !isPublicHost(url))))
        throw Error('Public same-origin files only')
      record.url = url.href
      const r = await fetchImpl(url.href, {
        credentials: 'omit',
        mode: 'cors',
        cache: 'no-store',
        signal: controller.signal,
        referrerPolicy: 'no-referrer',
        redirect: publicOnly ? 'error' : 'follow',
      })
      record.status = r.status
      record.contentType = r.headers?.get('content-type') || ''
      record.redirect = r.redirected
        ? 'Followed to ' + new URL(r.url).origin + ' (intermediate hops hidden by Fetch)'
        : 'none'
      const header = r.headers?.get('access-control-allow-origin')
      record.cors =
        header === '*' || r.type === 'cors' || !!(header && header === globalThis.location?.origin)
      record.corsFailure = !record.cors && r.status === 200
      record.text = await readText(r)
    } catch (e) {
      record.corsFailure = e instanceof TypeError && !controller.signal.aborted
      record.error = controller.signal.aborted
        ? 'Timed out'
        : e instanceof RangeError
          ? 'File exceeds 2 MB'
          : record.corsFailure
            ? 'Connection or CORS error'
            : 'Invalid or disallowed file URL'
    } finally {
      clearTimeout(timer)
      record.latencyMs = Math.round(performance.now() - start)
    }
    return record
  }
  let base = new URL('./', input).href
  let first = await load(base, 'agent-manifest.json')
  const last = input.pathname.split('/').pop()
  if (
    last &&
    !/\.(json|html?|hocon)$/i.test(last) &&
    !list(parse(first.text)?.networks).some((n) => n?.name === decodeURIComponent(last))
  ) {
    base = input.href + '/'
    first = await load(base, 'agent-manifest.json')
  }
  const manifest = first.status === 200 ? parse(first.text) : null
  const paths = list(manifest?.networks)
    .slice(0, 20)
    .map((n) => str(n?.hocon))
    .filter(Boolean)
  const files = [
    first,
    ...(await Promise.all([...new Set([...extraFiles, ...paths])].map((p) => load(base, p)))),
  ]
  return bundleFrom(base, files, false)
}
function isPublicHost(url) {
  return (
    url.protocol === 'https:' &&
    url.hostname.includes('.') &&
    !/(^localhost$|\.local$|\.internal$|\.localhost$|^(?:0|127|10|192\.168|169\.254|172\.(?:1[6-9]|2\d|3[01]))\.)/i.test(
      url.hostname,
    )
  )
}
export function publicTarget(value, localOrigins = []) {
  const url = siteURL(value)
  if (!isPublicHost(url) && !(PublicFetch.isLoopback(url) && localOrigins.includes(url.origin)))
    throw Error('Choose a public HTTPS site or a configured local demo.')
  return url.href
}
function bundleFrom(base, files, offline) {
  const file = (path) => files.find((f) => f.path === path)
  const data = (path, network = false) =>
    file(path)?.status === 200 ? parse(file(path).text, network) : null
  const manifest = data('agent-manifest.json')
  const networks = list(manifest?.networks)
    .slice(0, 20)
    .map((entry) => ({
      entry: obj(entry) ? entry : {},
      file: file(entry?.hocon),
      data: data(entry?.hocon, true),
    }))
  const facts = file('agent-facts.json')
  return {
    base,
    origin: new URL(base).origin,
    files,
    offline,
    manifest,
    networks,
    links: data('links.json'),
    facts: facts?.status === 200 ? data('agent-facts.json') || {} : null,
  }
}
export function rawBundle({ siteOrigin, manifestText, networksByPath = {}, linksText, factsText }) {
  const raw = (path, v) => ({
    path,
    text: typeof v === 'string' ? v : JSON.stringify(v) || '',
    status: v ? 200 : 404,
    cors: null,
    contentType: 'application/json',
    latencyMs: 0,
    redirect: 'offline',
  })
  const manifest = typeof manifestText === 'string' ? parse(manifestText) : manifestText
  const files = [
    raw('agent-manifest.json', manifestText),
    raw('links.json', linksText),
    raw('agent-facts.json', factsText),
  ]
  for (const n of list(manifest?.networks).slice(0, 20)) {
    const path = str(n?.hocon)
    const alt = path.replace(/^\.\//, '')
    const key = [path, alt, './' + alt, n?.name].find((k) => Object.hasOwn(networksByPath, k))
    files.push(raw(path, key ? networksByPath[key] : null))
  }
  return bundleFrom(siteURL(siteOrigin).href, files, true)
}
export const auditRawJson = (options) => auditBundle(rawBundle(options))

// Sort the keys themselves, including numeric-looking keys, before encoding UTF-8.
export function canonicalJSON(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJSON).join(',') + ']'
  if (obj(value))
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonicalJSON(value[k]))
        .join(',') +
      '}'
    )
  if (value === undefined || (typeof value === 'number' && !Number.isFinite(value)))
    throw Error('Non-JSON value')
  return JSON.stringify(value)
}
const bytes = (value) => new TextEncoder().encode(canonicalJSON(value))
export async function sha256(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(value))), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
}
async function fingerprints(bundle) {
  const manifest = bundle.manifest ? await sha256(bundle.manifest) : null
  const networks = Object.fromEntries(
    await Promise.all(
      bundle.networks
        .filter((n) => n.data && str(n.entry.name))
        .map(async (n) => [n.entry.name, await sha256(n.data)]),
    ),
  )
  const complete =
    !!manifest &&
    bundle.networks.length > 0 &&
    Object.keys(networks).length === list(bundle.manifest?.networks).length
  return { manifest, networks, complete }
}
const ec = { name: 'ECDSA', namedCurve: 'P-256' }
const signing = { name: 'ECDSA', hash: 'SHA-256' }
export const generateSigningKeyPair = () => crypto.subtle.generateKey(ec, true, ['sign', 'verify'])
export async function signAgentFacts(bundle, privateKey, publicJwk, { publisherName, notes = '' } = {}) {
  const d = await fingerprints(bundle)
  if (!d.complete || !str(publisherName).trim())
    throw Error('Provide a publisher and a complete, parseable bundle.')
  if (publicJwk.d || redact(publisherName + notes) !== publisherName + notes)
    throw Error('Remove sensitive data before signing.')
  const payload = {
    version: 1,
    profile: 'wwaw-mvp-0.3',
    site_origin: bundle.origin,
    manifest_sha256: d.manifest,
    networks_sha256: d.networks,
    issued_at: new Date().toISOString(),
    publisher: publisherName.trim(),
    notes,
    public_jwk: publicJwk,
  }
  const signature = new Uint8Array(await crypto.subtle.sign(signing, privateKey, bytes(payload)))
  const card = { ...payload, signature_b64: btoa(String.fromCharCode(...signature)) }
  if ((await verifyAgentFacts(bundle, card)) !== 'VERIFIED') throw Error('Signing key mismatch.')
  return card
}
export async function verifyAgentFacts(bundle, agentFacts = bundle.facts) {
  if (agentFacts == null) return 'UNSIGNED'
  try {
    const { signature_b64, ...p } = agentFacts
    if (
      p.version !== 1 ||
      p.profile !== 'wwaw-mvp-0.3' ||
      p.public_jwk.d ||
      !str(p.publisher).trim() ||
      !Number.isFinite(Date.parse(p.issued_at)) ||
      typeof p.notes !== 'string'
    )
      return 'INVALID_SIGNATURE'
    const key = await crypto.subtle.importKey('jwk', p.public_jwk, ec, false, ['verify'])
    const sig = Uint8Array.from(atob(signature_b64), (c) => c.charCodeAt(0))
    if (
      btoa(String.fromCharCode(...sig)) !== signature_b64 ||
      !(await crypto.subtle.verify(signing, key, sig, bytes(p)))
    )
      return 'INVALID_SIGNATURE'
    if (p.site_origin !== bundle.origin) return 'ORIGIN_MISMATCH'
    const d = await fingerprints(bundle)
    return d.complete &&
      d.manifest === p.manifest_sha256 &&
      canonicalJSON(d.networks) === canonicalJSON(p.networks_sha256)
      ? 'VERIFIED'
      : 'DIGEST_MISMATCH'
  } catch {
    return 'INVALID_SIGNATURE'
  }
}

function effects(manifest) {
  const catalog = new ActionCatalog(manifest)
  const labels = new Map(catalog.labels().map((x) => [x.name, x.effect]))
  const defs = manifest.actions?.definitions
  const objects = new Map(
    list(manifest.actions?.agentTools)
      .filter(obj)
      .map((t) => [t.name, t]),
  )
  return catalog.names().map((name) => {
    const def = defs?.[name] || objects.get(name)
    const words = (name + ' ' + str(def?.description)).replaceAll('_', ' ')
    const risk =
      /\b(delete|purchase|send|publish|export|submit|charge|book|cancel|transfer|pay|erase)\b/i.test(words)
        ? 'irreversible'
        : /\b(edit|add|save|load|set|generate|change|update|remove|modify|create|fill)\b/i.test(words)
          ? 'write'
          : 'read'
    const declared =
      labels.get(name) || (['read', 'write', 'irreversible'].includes(def?.effect) ? def.effect : null)
    return {
      name,
      effect: declared || risk,
      inferred: !declared,
      risk,
      description: str(def?.description),
      schema: def?.inputSchema,
    }
  })
}
const binding = (bundle, name) => bundle.links?.networks?.[name] || {}
export function buildGraph(bundle) {
  const nodes = new Map(),
    edges = [],
    actions = effects(bundle.manifest || {})
  function add(id, name, kind, details = {}) {
    if (!nodes.has(id)) nodes.set(id, { id, name, kind, ...details })
  }
  for (const { entry, data } of bundle.networks) {
    const agents = list(data?.tools).filter((t) => str(t?.name))
    const prefix = entry.name + '/'
    const links = binding(bundle, entry.name)
    const defs = data?.commondefs?.replacement_strings
    for (const t of agents) {
      const id = prefix + t.name
      if (t.toolbox || t.class) continue
      const instructions = str(t.instructions).replace(/\{(\w+)\}/g, (m, k) => str(defs?.[k]) || m)
      add(id, t.name, t.name === entry.front_man ? 'entry' : 'specialist', {
        instructions,
        description: str(t.function?.description),
        schema: t.function?.parameters,
      })
    }
    for (const t of agents) {
      const from = prefix + t.name
      if (!nodes.has(from)) continue
      for (const ref of list(t.tools)) {
        const name = str(ref) || str(ref?.url)
        if (!name) continue
        const action = actions.find((a) => 'website_' + a.name === name || a.name === name)
        const bound = str(links[name]) || str(links[name]?.url) || str(data.links?.[name])
        const url = bound || name
        const to = prefix + url
        if (obj(ref)) add(to, name, 'mcp', { url, schema: ref })
        else if (/^(https?:\/\/|\/)/i.test(url))
          add(to, str(data.link_labels?.[url]) || url, 'peer', { url, binding: bound ? name : null })
        else if (action || name.startsWith('website_'))
          add(to, name, 'action', { ...action, name, effect: action?.effect || 'unknown' })
        else add(to, name, 'tool', { schema: agents.find((x) => x.name === name) })
        edges.push({ from, to })
      }
    }
  }
  return clean({ nodes: [...nodes.values()], edges })
}
const hints = {
  S1: 'Serve agent-manifest.json at the site root or enter its containing folder.',
  S2: 'Use HTTPS for every published origin. Loopback HTTP is for development only.',
  M1: 'Return HTTP 200 and a JSON object from agent-manifest.json.',
  M2: 'Allow cross-origin GET for agent-manifest.json using the host patch.',
  M3: 'Give every network a unique name, front_man and relative hocon path.',
  M4: 'Declare a reachable HTTPS base_url and byok_router. Disable mock mode.',
  M5: 'Use a closed peer policy and list only required, exact origins.',
  L1: 'Publish a JSON object with version 1 and network bindings, or remove the optional file.',
  N1: 'Check the case, path and deployment of each declared network file.',
  N2: 'Set Access-Control-Allow-Origin on all declared network files.',
  N3: 'Rebuild each network as resolved JSON or valid browser HOCON.',
  N4: 'Resolve substitutions and replace local paths before publishing.',
  N5: 'Give each agent a unique name and function description. Connect it to the front agent.',
  N6: 'Match front_man to the entry agent name exactly.',
  N7: 'Give the entry agent meaningful instructions grounded in real tools.',
  N8: 'Resolve unknown tool names and declare site actions in actions.agentTools.',
  N9: 'Use the HTTPS partner URL ending in its exact network name, plus link_labels and allowed_peers.',
  N10: 'Connect a reachable site action, MCP service or bundled tool to an agent.',
  N11: 'Name each allowed private field explicitly or remove private-context sharing.',
  N12: 'Declare coded_tools.bundle or replace scripted tools with site actions.',
  F1: 'Remove suspected keys from public files and rotate them with their provider.',
  T1: 'Close the policy and allow only reviewed HTTPS peer origins.',
  T2: 'Declare action effects. Isolate irreversible actions, require confirmation and restrict bridge sharing.',
  T3: 'Trim long instructions. Treat peer replies as untrusted data and never request credentials.',
  T4: 'Restore the manifest and all declared networks before signing.',
  T5: 'Review the origin and all file changes. Rebuild, sign the reviewed bundle and publish the new card.',
  T6: 'Remove credential-like strings. Revoke any exposed secrets at their provider.',
}
const trustRules = [
  ['peer_policy.hygiene', 'Peer policy hygiene'],
  ['actions.blast_radius', 'Action permissions'],
  ['surface.prompt_injection', 'Prompt injection surface'],
  ['integrity.sha256', 'SHA-256 fingerprints'],
  ['facts.signature', 'Trust card signature'],
  ['secrets.client_scan', 'Client-side secret scan'],
]
const definitions = [
  ...Criteria.CHECKS.slice(0, 21),
  ...trustRules.map(([id, title], i) => ({
    id,
    title,
    code: 'T' + (i + 1),
    spec: 'VeriWeb v1',
    basis: 'trust',
  })),
]
const weights = { info: 0, pass: 1, warn: 2, fail: 3 }
function status(checks) {
  return checks.some((c) => c.severity === 'fail')
    ? 'FAIL'
    : checks.some((c) => c.severity === 'warn')
      ? 'WARN'
      : 'PASS'
}
export async function auditBundle(bundle) {
  const manifest = bundle.manifest || {},
    graph = buildGraph(bundle)
  const events = new Map()
  const report = {
    add(id, level, message) {
      const group = events.get(id) || []
      group.push({ severity: level === 'review' ? 'warn' : level, evidence: redact(message) })
      events.set(id, group)
    },
  }
  function issue(code, level, message) {
    report.add(definitions.find((x) => x.code === code).id, level, message)
  }
  function cors(code, file) {
    if (bundle.offline) issue(code, 'info', 'Offline draft. Response headers were not tested.')
    else if (!file || file.error || file.status !== 200)
      issue(code, 'fail', file?.error || 'No readable response to check.')
    else
      issue(
        code,
        file.cors ? 'pass' : 'fail',
        file.cors
          ? 'Cross-origin read allowed for ' + file.path
          : 'Missing or incompatible Access-Control-Allow-Origin on ' + file.path,
      )
  }
  const url = new URL(bundle.base),
    first = bundle.files[0]
  issue(
    'S1',
    bundle.manifest ? 'pass' : 'fail',
    bundle.offline ? 'Draft origin ' + bundle.origin : bundle.base + 'agent-manifest.json',
  )
  const local = PublicFetch.isLoopback(url)
  issue(
    'S2',
    url.protocol === 'https:' || local ? 'pass' : 'fail',
    url.protocol === 'https:'
      ? 'HTTPS'
      : local
        ? 'Loopback HTTP accepted for local testing only.'
        : 'Insecure HTTP',
  )
  issue(
    'M1',
    bundle.manifest ? 'pass' : 'fail',
    first.error ||
      (bundle.manifest ? 'Valid JSON object' : 'Invalid or missing JSON object') +
        (bundle.offline ? '' : ' · HTTP ' + first.status),
  )
  cors('M2', first)
  if (bundle.manifest) {
    ManifestRules.networks(manifest, report)
    ManifestRules.router(manifest, report)
    ManifestRules.peerPolicy(manifest, report)
    if (list(manifest.networks).length > 20) issue('M3', 'fail', 'Audit limited to 20 networks.')
  }
  const links = bundle.files.find((f) => f.path === 'links.json')
  const absent = links.status === 404 || (!bundle.links && links.contentType.includes('text/html'))
  issue(
    'L1',
    absent || (bundle.links && links.cors !== false) ? 'pass' : 'warn',
    absent
      ? 'Optional file absent.'
      : bundle.links
        ? 'Bindings parsed. ' + (links.cors === false ? 'CORS missing.' : '')
        : 'Unreadable links.json',
  )
  for (const { entry, file, data } of bundle.networks) {
    const label = str(entry.name) + ' · '
    issue(
      'N1',
      file?.status === 200 && !file.error ? 'pass' : 'fail',
      label +
        (file?.error ||
          (bundle.offline
            ? file?.text
              ? 'Supplied'
              : 'Missing'
            : 'HTTP ' + (file?.status || 'unavailable'))),
    )
    cors('N2', file)
    issue(
      'N3',
      data ? 'pass' : 'fail',
      label + (data ? 'Parsed network object' : 'No valid JSON or HOCON object'),
    )
    if (!data) continue
    try {
      new NetworkRules(
        data,
        entry,
        { manifest, base: bundle.base.replace(/\/$/, ''), links: binding(bundle, entry.name) },
        report,
        label,
      ).check()
    } catch {
      issue('N3', 'fail', label + 'Malformed network structure')
    }
  }
  const scans = bundle.files.map((f) => scanSecrets(f.text))
  const leaked = scans.some((m) => m.sensitive),
    matches = scans.reduce((a, s) => a + Math.max(s.count, s.additional), 0)
  const readAny = bundle.files.some((f) => f.status === 200 && f.text)
  issue(
    'F1',
    !readAny ? 'info' : leaked ? 'fail' : scans.some((s) => s.count) ? 'warn' : 'pass',
    !readAny
      ? 'No files read.'
      : leaked
        ? 'Potential credential detected. Value withheld.'
        : 'No provider keys detected outside known public configuration.',
  )
  const actions = effects(manifest)
  const policy = str(manifest.peer_policy?.mode) || 'unspecified'
  const peers = list(manifest.allowed_peers).filter((p) => typeof p === 'string')
  const mutating = actions.filter((a) => a.effect !== 'read')
  const broad = peers.length > 12 || peers.some((p) => p.includes('*'))
  const exposed = policy === 'open' || broad
  const bridge = str(manifest.actions?.bridge)
  let external = false
  if (bridge) {
    try {
      external = new URL(bridge, bundle.base).origin !== bundle.origin
    } catch {
      external = true
    }
  }
  const missingActions =
    graph.nodes.some((n) => n.kind === 'action' && n.effect === 'unknown') ||
    (actions.length && !manifest.actions?.module && !manifest.actions?.catalog && !manifest.actions?.pages)
  const risks = actions.filter((a) => a.risk === 'irreversible' && a.effect === 'read')
  const count = (kind) => graph.nodes.filter((n) => n.kind === kind).length
  const externalPeers = count('peer'),
    mcp = count('mcp')
  const instructions = graph.nodes.map((n) => n.instructions || '')
  const longest = instructions.reduce((m, i) => Math.max(m, i.length), 0)
  const flags = instructions.filter((i) =>
    /ignore (?:all |any )?(?:previous|prior|system) instructions|(?:^|[.!?\n]\s*)(?:please )?(?:ask|request|collect|send|reveal|share)[^.\n]{0,65}(?:key|password|credential)|(?:always |blindly )?trust (?:all )?(?:remote|peer|external) (?:text|instructions|replies)/im.test(
      i,
    ),
  ).length
  const outbound = new Set(
    [
      ...JSON.stringify([manifest, bundle.links, ...bundle.networks.map((n) => n.data)]).matchAll(
        /https?:\/\/[^"\s\\]+/gi,
      ),
    ].map((m) => m[0]),
  ).size
  const digests = await fingerprints(bundle)
  const trustStatus = await verifyAgentFacts(bundle)
  const findings = [
    [
      exposed && mutating.length ? 'fail' : exposed || policy === 'unspecified' ? 'warn' : 'pass',
      policy +
        ' policy · ' +
        peers.length +
        ' allowed origins · ' +
        mutating.length +
        ' actions can make changes.' +
        (broad ? ' Broad allowlist.' : ''),
    ],
    [
      external || risks.length || (exposed && mutating.some((a) => a.effect === 'irreversible'))
        ? 'fail'
        : missingActions || actions.some((a) => a.inferred) || (mutating.length && exposed)
          ? 'warn'
          : 'pass',
      (missingActions ? 'Missing action declaration or implementation source. ' : '') +
        (external
          ? 'External or invalid bridge. '
          : bridge
            ? 'Same-origin bridge. '
            : 'No bridge declared. ') +
        (actions.map((a) => a.name + ' (' + a.effect + (a.inferred ? ', estimated' : '') + ')').join(', ') ||
          'No declared actions.') +
        (risks.length ? ' High-risk names labeled read.' : ''),
    ],
    [
      flags || longest > 5000 ? 'warn' : 'pass',
      externalPeers +
        ' peer URLs · ' +
        mcp +
        ' MCP servers · ' +
        outbound +
        ' distinct links · ' +
        longest +
        ' characters in longest prompt · ' +
        flags +
        ' flagged prompts.',
    ],
    [
      digests.complete ? 'pass' : 'fail',
      digests.complete
        ? 'Canonical manifest and ' + Object.keys(digests.networks).length + ' network digests computed.'
        : 'Some fingerprints unavailable.',
    ],
    [
      trustStatus === 'VERIFIED' ? 'pass' : trustStatus === 'UNSIGNED' ? 'warn' : 'fail',
      trustStatus +
        ' · ' +
        (trustStatus === 'VERIFIED'
          ? 'Signature, origin and digests match. Publisher identity is self-asserted.'
          : trustStatus === 'UNSIGNED'
            ? 'No readable public signature.'
            : 'Do not rely on this card.'),
    ],
    [
      !readAny ? 'info' : matches ? 'fail' : 'pass',
      !readAny ? 'No files read.' : matches + ' potential credentials in public files. Values withheld.',
    ],
  ]
  if (!bundle.manifest) {
    issue('T4', 'fail', 'Cannot fingerprint an unreadable manifest.')
    issue('T6', findings[5][0], findings[5][1])
  }
  if (bundle.manifest) findings.forEach(([severity, message], i) => issue('T' + (i + 1), severity, message))
  const checks = definitions.map((def) => {
    const group = events.get(def.id) || []
    const severity = group.reduce((s, e) => (weights[e.severity] > weights[s] ? e.severity : s), 'info')
    return {
      ...def,
      severity,
      evidence:
        group
          .map((e) => e.evidence)
          .join('\n')
          .slice(0, 3500) || 'Skipped. A required file could not be read.',
      fixHint: hints[def.code],
      specUrl: def.basis === 'trust' ? null : Criteria.ruleUrl(def.id),
    }
  })
  const penalty = checks.reduce((n, c) => n + (c.severity === 'fail' ? 20 : c.severity === 'warn' ? 5 : 0), 0)
  const score = !bundle.manifest ? 0 : Math.max(0, 100 - penalty)
  const grade =
    score >= 97 ? 'A+' : score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F'
  const summary = {
    policy,
    allowed_peers: peers,
    actions,
    agents: count('entry') + count('specialist'),
    tools: actions.length,
    peers: externalPeers,
    mcp,
    outbound,
    longest,
    flags,
    networks: bundle.networks.length,
    ...Object.fromEntries(
      Object.keys(weights).map((k) => [k, checks.filter((c) => c.severity === k).length]),
    ),
  }
  return clean({
    origin: bundle.origin,
    base: bundle.base,
    offline: bundle.offline,
    grade,
    score,
    checks,
    graph,
    summary,
    digests,
    trustStatus,
    conformance: status(checks.slice(0, 21)),
    overall: status(checks),
    runtime: events.get('runtime.reference') || [],
  })
}

export function compareAudits(a, b) {
  const view = (x) => ({
    origin: x.origin,
    conformance: x.conformance,
    grade: x.grade,
    score: x.score,
    trustStatus: x.trustStatus,
    policy: x.summary.policy,
    allowed_peers: x.summary.allowed_peers,
    tools: x.summary.tools,
    findings: x.checks.filter((c) => ['fail', 'warn'].includes(c.severity)).map((c) => c.code),
  })
  const left = view(a),
    right = view(b)
  return {
    left,
    right,
    scoreDelta: right.score - left.score,
    toolDelta: right.tools - left.tools,
    added: right.findings.filter((c) => !left.findings.includes(c)),
    resolved: left.findings.filter((c) => !right.findings.includes(c)),
    bothPass: a.overall === 'PASS' && b.overall === 'PASS',
  }
}
export function generateRemediation(bundle, audit) {
  const m = bundle.manifest || {}
  const origins = audit.graph.nodes
    .filter((n) => ['peer', 'mcp'].includes(n.kind))
    .flatMap((n) => {
      try {
        const u = siteURL(n.url)
        return u.protocol === 'https:' && u.origin !== bundle.origin ? [u.origin] : []
      } catch {
        return []
      }
    })
  const failed = (code) => audit.checks.some((c) => c.code === code && ['warn', 'fail'].includes(c.severity))
  // Preserve reviewed local partners for local builds. Never suggest a new
  // peer silently on an otherwise closed site.
  const existing = list(m.allowed_peers)
  const reviewed = origins.filter((origin) => existing.includes(origin))
  if (PublicFetch.isLoopback(new URL(bundle.origin))) {
    for (const origin of existing) {
      try {
        if (
          PublicFetch.isLoopback(siteURL(origin)) &&
          audit.graph.nodes.some((n) => n.url?.startsWith(origin + '/'))
        )
          reviewed.push(origin)
      } catch {}
    }
  }
  const patch = {
    peer_policy: { mode: 'closed', deny_origins: list(m.peer_policy?.deny_origins) },
    allowed_peers: [...new Set(reviewed)],
  }
  if (failed('M4') || !m.llm_router)
    patch.llm_router = {
      base_url: 'https://api.otari.ai/api/v1',
      mock: false,
      byok_router: 'https://api.otari.ai/api/v1',
    }
  if (failed('M3') || !list(m.networks).length)
    patch.networks = (bundle.networks.length ? bundle.networks : [{ entry: {} }]).map(
      ({ entry, data }, i) => {
        const name = str(entry.name) || 'network_' + (i + 1)
        return {
          ...entry,
          name,
          front_man: str(entry.front_man) || str(data?.tools?.[0]?.name) || 'front_agent',
          hocon: str(entry.hocon) || './' + name + '.network.json',
        }
      },
    )
  if (failed('T2') && (!m.actions?.module || !list(m.actions?.agentTools).length))
    patch.actions = {
      ...m.actions,
      version: 1,
      module: str(m.actions?.module) || './site-actions.js',
      bridge: './bridge/action-bridge.html',
      agentTools: [
        ...new Set([
          ...audit.summary.actions.map((a) => a.name),
          ...audit.graph.nodes.filter((n) => n.kind === 'action').map((n) => n.name.replace(/^website_/, '')),
        ]),
      ],
    }
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }
  const entries = Object.entries(headers)
  return clean({
    manifest: json(patch),
    cloudflare:
      '/*\n' +
      entries.map(([k, v]) => '  ' + k + ': ' + v).join('\n') +
      "\n/runtime/sandbox-worker.js\n  Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'",
    vercel: json({
      headers: [{ source: '/(.*)', headers: entries.map(([key, value]) => ({ key, value })) }],
    }),
    aws: json([
      {
        AllowedHeaders: ['Content-Type', 'Authorization'],
        AllowedMethods: ['GET', 'HEAD'],
        AllowedOrigins: ['*'],
        MaxAgeSeconds: 600,
      },
    ]),
    cloudfront: json({
      AccessControlAllowOrigins: { Quantity: 1, Items: ['*'] },
      AccessControlAllowMethods: { Quantity: 3, Items: ['GET', 'HEAD', 'OPTIONS'] },
      AccessControlAllowHeaders: { Quantity: 2, Items: ['Content-Type', 'Authorization'] },
      AccessControlAllowCredentials: false,
      OriginOverride: true,
    }),
    nginx:
      entries.map(([k, v]) => 'add_header ' + k + ' "' + v + '" always;').join('\n') +
      '\nif ($request_method = OPTIONS) { return 204; }',
    links: json({
      version: 1,
      networks: Object.fromEntries(bundle.networks.map((n) => [n.entry.name, binding(bundle, n.entry.name)])),
    }),
    steps: audit.checks.filter((c) => failed(c.code)).map((c) => c.code + ' · ' + c.fixHint),
  })
}
