import { auditBundle, fetchSiteBundle, publicTarget, compareAudits } from './veriweb-core.mjs'
import { presets } from '../presets.js'
const localOrigins = Object.values(presets).map((x) => new URL(x).origin)
export async function inspect(url) {
  const bundle = await fetchSiteBundle(publicTarget(url, localOrigins), { publicOnly: true })
  const audit = await auditBundle(bundle)
  return { bundle, audit }
}
export function concise(a) {
  // Limit tool payloads and never pass raw files, instructions, or signing material.
  const { origin, base, conformance, score, grade, trustStatus, offline } = a
  const { agents, tools, policy, peers, mcp, pass, warn, fail, allowed_peers } = a.summary
  const report = {
    ok: true,
    origin,
    base,
    offline,
    conformance,
    score,
    grade,
    trustStatus,
    agents,
    tools,
    policy,
    peers,
    mcp,
    allowed_peers: allowed_peers.slice(0, 12),
    pass,
    warn,
    fail,
    manifest_sha256: a.digests.manifest,
    networks_sha256: a.digests.networks,
    scope: 'File audit only. Self-signatures do not establish identity.',
    findings: a.checks
      .filter((c) => ['fail', 'warn'].includes(c.severity))
      .map((c) => ({
        code: c.code,
        severity: c.severity,
        evidence: c.evidence.slice(0, 300),
        fix: c.fixHint,
      })),
  }
  return bounded(report)
}
export const refusal = (reason) => ({ ok: false, reason })
export const bounded = (value) =>
  new TextEncoder().encode(JSON.stringify(value)).length < 60000
    ? structuredClone(value)
    : refusal('Report exceeds the tool limit. Review it on the page.')
export async function scan({ url }) {
  try {
    return concise((await inspect(url)).audit)
  } catch {
    return refusal('Provide a public HTTPS site or configured local demo URL.')
  }
}
export async function compare({ urlA, urlB }, active) {
  if (!urlB || (!urlA && !active)) return refusal('Supply both public site URLs.')
  try {
    const [left, right] = await Promise.all([urlA ? inspect(urlA) : { audit: active }, inspect(urlB)])
    return bounded({ ok: true, ...compareAudits(left.audit, right.audit) })
  } catch {
    return refusal('Provide two valid public URLs.')
  }
}
