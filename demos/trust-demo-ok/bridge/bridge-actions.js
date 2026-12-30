import { catalog } from '../catalog.js'
export function registerActions(actions) {
  actions.register({ ...catalog, availability: 'bridge', callerOrigins: ['*'] })
}
