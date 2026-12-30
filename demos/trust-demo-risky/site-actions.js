import { App } from './app.js'
export function registerActions(actions) {
  actions.register({
    name: 'delete_mock_record',
    effect: 'irreversible',
    description: 'Simulate deleting a fictional record on request. No actual deletion.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: (args) => App.page.simulate(args),
  })
}
