// Public definitions are also published as action metadata for inspection.
const schema = (properties = {}, required = Object.keys(properties)) => ({
  type: 'object',
  additionalProperties: false,
  properties,
  required,
})
const url = {
  type: 'string',
  minLength: 8,
  maxLength: 1024,
  description: 'Public site or network URL supplied by the visitor, without secrets.',
}
const action = (effect, description, inputSchema = schema()) => ({ effect, description, inputSchema })
export const definitions = {
  get_audit_report: action(
    'read',
    'Read the current scan, digest, findings and expectedVersion in each turn that needs it.',
  ),
  scan_url: action(
    'read',
    'Check a supplied public site and return its file report without replacing the current scan.',
    schema({ url }),
  ),
  compare_sites: action(
    'read',
    'Compare two public URLs. On the page omit urlA for the active scan. Peer callers must supply both URLs.',
    schema({ urlA: url, urlB: url }, ['urlB']),
  ),
  get_network_graph: action(
    'read',
    'Read the active agent graph, peer policy, allowed origins and action effects.',
  ),
  load_preset: action(
    'write',
    'Change the active report only when the visitor asks. Return its new version and findings.',
    schema({
      preset: {
        type: 'string',
        enum: ['self', 'demo_ok', 'demo_risky'],
        description: 'The example requested by the visitor.',
      },
    }),
  ),
  generate_fix_bundle: action(
    'write',
    'Open the studio only when the visitor asks for fixes. Prepare local snippets without editing any site.',
    schema({
      host: {
        type: 'string',
        enum: ['cloudflare', 'vercel', 'aws', 'nginx'],
        description: 'Hosting provider. Use cloudflare for Netlify.',
      },
    }),
  ),
  export_trust_card: action(
    'irreversible',
    'Generate a fresh signing key and download agent-facts.json. Ask for a publisher. In this turn first call website_get_audit_report and wait for its result. Pass its expectedVersion. The browser asks for confirmation.',
    schema({
      publisherName: {
        type: 'string',
        minLength: 1,
        maxLength: 80,
        description: 'Publisher provided by the visitor.',
      },
      expectedVersion: {
        type: 'integer',
        minimum: 1,
        description: 'Current expectedVersion from the latest report in this turn.',
      },
    }),
  ),
}
