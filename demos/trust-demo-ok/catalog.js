import { presets } from './presets.js'
export const datasets = [
  { name: 'Tree canopy', coverage: 'Three districts', cadence: 'Annual', rows: 318, format: 'GeoJSON' },
  { name: 'Cycle counters', coverage: 'Six trails', cadence: 'Monthly', rows: 72, format: 'CSV' },
  { name: 'Park access', coverage: 'Four neighborhoods', cadence: 'Quarterly', rows: 16, format: 'JSON' },
]
export const catalog = {
  name: 'get_datasets',
  effect: 'read',
  description:
    'Read the public sample datasets, coverage, update intervals and the VeriWeb link before answering.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  execute: () => ({ ok: true, sample: true, datasets: structuredClone(datasets), veriweb: presets.self }),
}
