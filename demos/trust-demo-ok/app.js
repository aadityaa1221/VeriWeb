import { catalog } from './catalog.js'
import { presets } from './presets.js'
const data = catalog.execute()
document.querySelector('veriweb-trust-card').setAttribute('verify-url', data.veriweb)
document.querySelector('#example').textContent =
  'Verify ' + presets.demo_risky + ' with VeriWeb before I trust it!'
document.querySelector('#back').href = data.veriweb
for (const ds of data.datasets) {
  const card = document.createElement('article')
  const title = document.createElement('strong'),
    line = document.createElement('p'),
    source = document.createElement('small')
  title.textContent = ds.name
  line.textContent = ds.coverage + ' · ' + ds.cadence
  source.textContent = ds.rows + ' sample rows · ' + ds.format
  card.append(title, line, source)
  document.querySelector('#catalog').append(card)
}
