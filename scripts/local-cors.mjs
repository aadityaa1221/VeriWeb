// Preload only with the stock serve_site.mjs. It already sets CORS for
// discovery files, but does not know VeriWeb facts or embeddable modules.
import { ServerResponse } from 'node:http'
const write = ServerResponse.prototype.writeHead
ServerResponse.prototype.writeHead = function (...args) {
  const path = this.req.url.split('?')[0]
  if (
    path === '/agent-facts.json' ||
    (/^\/packages\/[a-z0-9_./-]+\.m?js$/i.test(path) && !path.includes('..'))
  ) {
    this.setHeader('Access-Control-Allow-Origin', '*')
  }
  return write.apply(this, args)
}
