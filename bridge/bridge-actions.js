// No page state, DOM, assistant, cookies or signing actions in this module.
import { definitions } from '../packages/actions.mjs'
import { scan, compare } from '../packages/reports.mjs'
export function registerActions(actions) {
  for (const [name, execute] of [
    ['scan_url', (args) => scan(args)],
    ['compare_sites', (args) => compare(args)],
  ]) {
    actions.register({
      name,
      ...definitions[name],
      effect: 'read',
      availability: 'bridge',
      callerOrigins: ['*'],
      execute,
    })
  }
}
