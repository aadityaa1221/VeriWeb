# VeriWeb

**Test-Drive Without a Key** · Open the scanner and select **Risky peer demo**. A site can publish valid network files and still expose an unsafe policy or an outdated trust card. Inspect the failed checks, open **Fix & sign studio**, then select **Scan clean peer**. These are two different fixtures. No site is edited.

VeriWeb is a browser-native workbench for the Worldwide Agentic Web MVP Profile 0.3. It shows the evidence behind a score, which tools each agent can call, and whether a self-issued signature still matches a site’s published data. It also runs its own four-agent network. Everything is served as static files, with no application server, CDN, build framework or npm install.

## Quick start

Use Git and Node 22 or later. The build is ready for the three local addresses below. Run these commands in a folder where you want to keep both repositories side by side. The second clone provides the server and official conformance checker at the tested revision.

```sh
git clone https://github.com/aadityaa1221/VeriWeb.git
git clone https://github.com/cognizant-ai-labs/agentic-web.git agentic-web-ref
git -C agentic-web-ref checkout --detach c1083748806d7c1d84fea06e85142630c39f73cb
cd VeriWeb
```

From the VeriWeb repository root, start all three sites in the same terminal. If your reference checkout is elsewhere, set `REF` to its absolute path first.

```sh
export REF="${REF:-$PWD/../agentic-web-ref}"
export SKILL_DIR="$REF/skills/agentify-website"
node scripts/start-local.mjs
```

Open [VeriWeb](http://localhost:8081/), [Open Civic Data](http://127.0.0.1:8082/) and the [Risky Peer Fixture](http://[::1]:8083/). Stop all three with Ctrl+C. Use exactly these host names because they are part of each signature. A different host can also change the consent behavior.

To start them one per terminal instead, run each command from the same project root with `SKILL_DIR` set.

```sh
node --import ./scripts/local-cors.mjs "$SKILL_DIR/scripts/serve_site.mjs" . --port 8081 --open-as localhost
node --import ./scripts/local-cors.mjs "$SKILL_DIR/scripts/serve_site.mjs" demos/trust-demo-ok --port 8082 --open-as 127.0.0.1
node --import ./scripts/local-cors.mjs "$SKILL_DIR/scripts/serve_site.mjs" demos/trust-demo-risky --host ::1 --port 8083
```

The Node preload extends the server’s CORS coverage to `agent-facts.json` and embeddable ES modules. The upstream server already covers the standard discovery and network files. Opening HTML via `file://` does not work.

## What to try

| Site | File audit | VeriWeb result | What to inspect |
| --- | --- | --- | --- |
| VeriWeb | PASS | 100 · A+ · VERIFIED | 4 agents, 7 tools, 2 shared reads, isolated signing |
| Open Civic Data | PASS | 100 · A+ · VERIFIED | A public sample catalog, real partner URL and embedded badge |
| Risky Peer Fixture | PASS | 35 · F · DIGEST_MISMATCH | T1 open policy, T2 mock irreversible action, T3 excessive instructions, T5 changed manifest |

1. **Overview & trust card** shows expandable results, official rule references, raw file metadata, digests, report export and an embed snippet. Compare a second URL without changing the active scan.
2. **Agent topology** shows delegation, actions, MCP descriptors and peer bindings. Drag to pan, use zoom controls and select nodes to read instructions, schemas and effects.
3. **Fix & sign studio** creates reviewable configuration snippets for manifest, links, Cloudflare Pages, Netlify, Vercel, S3, CloudFront and Nginx. Apply changes to your own source, rebuild and scan again. Sign the reviewed snapshot with a fresh in-memory key. Review the origin, publisher and manifest digest before downloading. To test a card, paste or upload it and verify against the active snapshot.
4. **Agent workbench** contains the official assistant and an offline editor. Paste a manifest, one network object or an object keyed by network file path, and optional links and facts. Multiple JSON files can be selected together. Offline mode makes no requests for the draft and marks CORS untested. Only use public data with the assistant.

## Reading the report

The engraving is generated locally from the manifest’s SHA-256 digest. Each of the 64 inner ticks represents one hexadecimal digit. Use the shortened digest to locate the record, then compare the full values in **SHA-256 digests**. The pattern alone cannot verify a signature or a publisher. The card lists verification separately from file conformance.

Select an agent or tool in **Agent topology** to trace the connections that enter or leave it. Use Tab and Enter to inspect a node by keyboard, then Escape to close the inspector. On phones the nodes run vertically. Drag to pan, or use **Fit** to see the whole network.

The scanner serves IBM Plex Sans and IBM Plex Mono from `fonts/` with their SIL Open Font License. Keep this directory and `engraving.js` in the release. No font service or image API is involved.

## Scoring and trust model

The deterministic audit applies 21 file rules (S1–F1) and six additional trust checks. It uses vendored, browser-adapted reference predicates for manifest and network checks. It starts at 100 and subtracts 20 per failure and 5 per warning, with a floor of zero. An unreadable manifest scores zero. A+ starts at 97, A at 90, B at 80, C at 70 and D at 60. Other scores receive F. The file badge excludes T1–T6. The official runner also evaluates R1 and P1–P6. Only its own result establishes a Stage 1 pass.

| Rule | Evidence |
| --- | --- |
| T1 | Peer mode, allowed origins and tools that can make changes |
| T2 | Declared action effects, inferred risks, missing declarations and external bridges |
| T3 | Counts of peers, MCP, links, long instructions and selected risky phrases |
| T4 | SHA-256 of UTF-8 JSON with recursively sorted keys and preserved array order |
| T5 | ECDSA P-256 signature, origin and exact manifest and network digests |
| T6 | Masked credential patterns, including bearer and cloud access identifiers |

An `agent-facts.json` signature covers all fields except `signature_b64`. The public key travels with the signature. A verified result confirms consistency with that key and snapshot. It cannot establish who controls a domain or a key, detect replacement of both a key and its signature, or guarantee safe behavior. Check the key independently. Scripts, links and action implementations are outside the signed digests. Rerun the scan after deployment. New configurations use new ephemeral keys. Only the manual UI offers a private JWK backup. Keep that file out of source control.

Reads go straight to the target via Fetch with credentials omitted. The scanner never loads scanned JavaScript as code. The assistant and peer bridge restrict public scans to HTTPS sites or configured loopback demos, reject credentials and query strings, and read same-origin target files without redirects. Browser errors can obscure the difference between CORS, DNS and connectivity. Redirect history beyond the final response is hidden. Limits include 20 declared networks, 2 MB per public file, 64 nested levels and a default 7.5 second timeout per fetch. File-based heuristics can miss unsafe actions or flag harmless text. An absent or unreadable facts card cannot be verified. Offline scans cannot prove publication, origin control or public CORS. The local score accepts loopback HTTP. The official runner reports an S2 warning there.

## AI and linked sites

Connect in **Agent Workbench → AI model settings**. Choose **Connect with Otari (US)** or **Connect with Otari (EU)** for your account region, or paste your own key in the settings field. Save and start. The default is `alibaba/qwen3.8-flash` at `https://api.otari.ai/api/v1`. The supplied runtime selects `https://eu.api.otari.ai/api/v1` for EU keys. A different BYOK provider must support browser CORS and tool calls.

The selected provider receives chat messages and site data read by tools. Use only public URLs and data. Never put credentials in chat, queries, network instructions, a source file or a screenshot. Browser setups may persist. On loopback the runtime can copy saved keys into a cookie visible across ports on the same host. Use separate host names and a low-limit test key. Afterwards delete the saved setup under Advanced settings and close the tab.

### Network and actions

The callable network is `http://localhost:8081/veriweb_advisor`. A network URL is a base followed by its network name, without a file extension. The clean peer’s `http://127.0.0.1:8082/dataset_helper` calls that URL directly through `tools`, `link_labels` and `allowed_peers`. Its chat can ask “Verify http://[::1]:8083/ with VeriWeb before I trust it!” The partner runs in the visitor’s browser on their chosen router and budget after consent. Only the requested public URL and task should go to the partner. The runtime does not filter the request text for personal data. Inspect it before approving. VeriWeb has no outbound partner network. Assistant-triggered cross-origin lookups request separate contact consent before fetching.

| Agent | Responsibility | Page tools |
| --- | --- | --- |
| trust_concierge | Front agent, CRUSE presentation and delegation | get_audit_report, scan_url, compare_sites, load_preset |
| conformance_auditor | Interpret failed file checks, prepare patches | get_audit_report, generate_fix_bundle |
| security_reviewer | Analyze risk and handle confirmed exports | get_audit_report, get_network_graph, export_trust_card |
| interop_broker | Compare policies and explain linking | get_audit_report, compare_sites, get_network_graph |

| Action | Effect | App.page method | Public bridge |
| --- | --- | --- | --- |
| scan_url | read | scanUrl | yes |
| compare_sites | read | compareSites | yes, both URLs required |
| get_audit_report | read | getAuditReport | no |
| get_network_graph | read | getNetworkGraph | no |
| load_preset | write | loadPreset | no |
| generate_fix_bundle | write | generateFixBundle | no |
| export_trust_card | irreversible | checkExportTrustCard then exportTrustCard | no |

Agent URL reads return results without replacing the active scan. The manual scanner and preset buttons update the viewer. The security reviewer alone owns export and must read the active version. A stale version, incomplete scan, suspicious credentials or invalid publisher stops export. The page can neither deploy a site nor rotate a visitor’s keys.

`bridge/bridge-actions.js` exposes two stateless reads to `callerOrigins: ["*"]`. It imports no DOM code. The clean peer shares only `get_datasets`. The risky fixture exposes no bridge tools. Its local deletion action is a confirmed simulation that always changes zero records.

### Runtime limits

The bundled, upstream-patched nsdeploy runtime is unchanged. Its writes run immediately, an MVP gap against §3.1. VeriWeb confines writes to reversible local UI changes. Only irreversible actions get an action confirmation dialog. Model output and remote text can still be misleading.

The consent card displays the host and the first 140 characters. The partner receives the full request. Always allow applies to that host until reload. A message allows up to four partner calls and one per partner. Token estimates exclude part of the work. A stalled partner can require reloading. Use one canonical HTTPS host per site at the domain root. Older runtimes without per-agent toolbox support may fail to connect. Everything published, including network instructions, is public. Static hosting cannot hold server-side secrets.

## Reuse

```js
import { fetchSiteBundle, auditBundle, generateRemediation } from './packages/veriweb-core.mjs'
const bundle = await fetchSiteBundle('http://localhost:8081/')
const report = await auditBundle(bundle)
console.log(report.grade, report.trustStatus, generateRemediation(bundle, report).manifest)
```

Serve `packages/` together, including the pure local `rules/` modules and their license. No npm dependencies are needed. Replace the example origins with your sites.

```html
<script type="module" src="https://veriweb.example/packages/veriweb-trust-card.js"></script>
<veriweb-trust-card site="https://data.example/"
  verify-url="https://veriweb.example/"></veriweb-trust-card>
```

`app.js` owns state. `view.js` and `topology.js` render it. `site-actions.js` and `site.js` share the exact same page module. `packages/actions.mjs` defines schemas and effects. `packages/reports.mjs` limits data returned to the model. The network and discovery outputs come only from the official build. Edit the JSON-compatible HOCON sources and `agent-manifest.json`, then configure again. This helper regenerates the direct-link manifests, empty slot maps, demo presets, canonical action definitions, generated files and cards. It refreshes the clean peer’s component copy.

## Verify locally

Start the servers above, then use a second shell with the same variables and project directory.

```sh
node "$SKILL_DIR/scripts/build_network.mjs" veriweb_advisor.hocon --manifest agent-manifest.json --check
(cd demos/trust-demo-ok && node "$SKILL_DIR/scripts/build_network.mjs" dataset_helper.hocon --manifest agent-manifest.json --check)
node --test "tests/*.test.mjs"
node scripts/verify-files.mjs
node "$SKILL_DIR/scripts/check_partner.mjs" http://localhost:8081/veriweb_advisor
node "$SKILL_DIR/scripts/check_partner.mjs" http://localhost:8081/veriweb_advisor --origin http://127.0.0.1:8082
node "$REF/conformance/check_site.mjs" http://localhost:8081/ --local-site --scripted-only
node "$REF/conformance/check_site.mjs" http://127.0.0.1:8082/ --local-site --scripted-only
```

Local verification on 30 December 2026 used Node 26.15.0 and Chrome Headless Shell 159.0.8154.112 with a fresh context per try. Both scripted site checks returned **Result: PASS**. S2 warns about loopback HTTP. P2 was skipped. The clean peer has no irreversible action for P4. Both partner checks passed, all 57 Node tests passed, and the real cross-origin iframe returned a digest mismatch and a −65 score delta. The intentionally risky build warns about its open policy and 8,207-character prompt. Both warnings are intentional.

The checker requires `--local-site` to allow loopback page traffic in this revision. If Chrome is outside a default location, add `--chrome /path/to/chrome`. Run this check with the full page. `--files-only` cannot establish a passing result.

## Publish on three origins

Reserve three HTTPS domains first. Run this from the project root with the actual addresses. The helper does not publish or upload anything. It rewrites the local configuration, compiles the networks, and signs each origin with a fresh key. The risky manifest deliberately changes after signing. Package into a new output directory for each release.

```sh
node scripts/configure-deploy.mjs --veriweb-url https://veriweb.example --ok-url https://data.example --risky-url https://risk.example
node --test "tests/*.test.mjs"
node scripts/verify-files.mjs
node scripts/package-sites.mjs release-1
```

Use a new directory with an existing parent or use `node scripts/package-sites.mjs` to create `dist/` for a first build. Publish **only** the contents of each matching folder, including `.well-known/` and `_headers`. Keep the fixture clearly labeled.

| Folder | Origin in the example |
| --- | --- |
| veriweb | https://veriweb.example |
| trust-demo-ok | https://data.example |
| trust-demo-risky | https://risk.example |

For Cloudflare Pages or Netlify, include `_headers`. For AWS, use the S3 CORS and CloudFront response policy snippets in the studio. Serve modules as JavaScript and JSON as JSON. Allow `Access-Control-Allow-Origin: *` on public files, including `agent-manifest.json`, each `*.network.json`, `agent-facts.json`, `links.json`, `agent-mcp.json`, the two `.well-known/nsdeploy*.json` files and the component modules. Preserve the worker CSP in `_headers`. Do not block framing for `bridge/`. Avoid fallback rewrites that return HTML for missing JSON.

After publication, repeat the live checks. Set `CONFORMANCE_OTARI_API_KEY` in your private shell environment if you want real model testing. Never store its value in the repository or command history.

```sh
node "$SKILL_DIR/scripts/check_partner.mjs" https://veriweb.example/veriweb_advisor --origin https://data.example
node "$REF/conformance/check_site.mjs" https://veriweb.example/
node "$REF/conformance/check_site.mjs" https://data.example/
```

Run every sample query with a real account, verify the decline and consent flows, and record genuine feedback. You can propose a hosted site for the [agentic websites list](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/agentic_websites.md) or NANDA Index. To return to the three loopback addresses, run `node scripts/configure-deploy.mjs --local`.

Original VeriWeb work is MIT licensed. The upstream runtime, conformance modules and adapted templates retain Apache 2.0 licensing. See [NOTICE.md](NOTICE.md) and [LICENSE](LICENSE).
