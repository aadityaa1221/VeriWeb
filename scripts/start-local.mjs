import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const cwd = fileURLToPath(new URL('..', import.meta.url))
const skill =
  process.env.SKILL_DIR ||
  join(homedir(), '.gemini/antigravity/scratch/agentic-web-ref/skills/agentify-website')
const sites = [
  ['.', '--port', '8081', '--open-as', 'localhost'],
  ['demos/trust-demo-ok', '--port', '8082', '--open-as', '127.0.0.1'],
  ['demos/trust-demo-risky', '--port', '8083', '--host', '::1'],
]
let closing = false
function stop() {
  closing = true
  for (const child of children) if (child.exitCode === null && !child.killed) child.kill('SIGTERM')
}
const children = sites.map((args) => {
  const child = spawn(
    process.execPath,
    ['--import', './scripts/local-cors.mjs', join(skill, 'scripts/serve_site.mjs'), ...args],
    { cwd, stdio: 'inherit' },
  )
  child.on('exit', (code, signal) => {
    if (!closing && signal !== 'SIGINT') {
      process.exitCode = code || 1
      stop()
    }
  })
  return child
})
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
