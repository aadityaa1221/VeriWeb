const palette = {
  entry: '#067165',
  specialist: '#718598',
  read: '#549885',
  write: '#bb720a',
  irreversible: '#be5355',
  peer: '#886e8c',
  mcp: '#207eac',
  tool: '#607388',
  unknown: '#607388',
}
const label = {
  entry: 'Entry',
  specialist: 'Specialist',
  read: 'Read',
  write: 'Write',
  irreversible: 'Irreversible',
  peer: 'External peer',
  mcp: 'MCP',
  tool: 'Tool',
  unknown: 'Unknown',
}
const $ = (id) => document.getElementById(id)
function elem(tag, attrs = {}, text = '') {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
  el.textContent = text
  return el
}
function inspect(n, edges, onClose) {
  const drawer = $('inspector')
  const close = document.createElement('button')
  close.className = 'plain push'
  close.textContent = 'Close'
  close.onclick = () => {
    drawer.hidden = true
    onClose()
  }
  drawer.onkeydown = (e) => {
    if (e.key === 'Escape') close.click()
  }
  drawer.scrollTop = 0
  const name = document.createElement('h3')
  name.textContent = n.name
  drawer.replaceChildren(close, name)
  drawer.hidden = false
  const risk = n.effect || n.kind
  const note = {
    irreversible: 'Requires explicit confirmation. Review all arguments before proceeding.',
    write: 'Runs immediately. Check that every change can be undone.',
    read: 'Declared or inferred lookup. Inspect the implementation before relying on this.',
    peer: 'Cross-origin call. Review the exact URL, consent request and allowed origins.',
    mcp: 'External service. Review endpoint permissions and origin policy.',
  }[risk]
  const fields = {
    Role: label[risk] + (n.inferred ? ' (estimated)' : ''),
    Permissions: note,
    Description: n.description,
    URL: n.url,
    Binding: n.binding,
    Calls: edges
      .filter((e) => e.from === n.id)
      .map((e) => e.to.slice(e.to.indexOf('/') + 1))
      .join(', '),
    'Called by': edges
      .filter((e) => e.to === n.id)
      .map((e) => e.from.split('/').pop())
      .join(', '),
    'Input schema': n.schema,
    Instructions: n.instructions,
  }
  for (const [k, v] of Object.entries(fields)) {
    if (!v) continue
    const head = document.createElement('strong'),
      body = document.createElement(k === 'Input schema' ? 'pre' : 'p')
    head.textContent = k
    body.textContent = typeof v === 'object' ? JSON.stringify(v, null, 2) : v
    drawer.append(head, body)
  }
  close.focus({ preventScroll: true })
  if (drawer.getBoundingClientRect().top > window.innerHeight - 120)
    drawer.scrollIntoView({ block: 'center' })
}
export function renderGraph({ nodes, edges }) {
  const svg = $('dag')
  $('inspector').hidden = true
  $('legend').innerHTML = Object.keys(label)
    .slice(0, 7)
    .map((k) => '<span><b class="dot" style="background:' + palette[k] + '"></b>' + label[k] + '</span>')
    .join('')
  svg.replaceChildren()
  const cols = [[], [], []]
  nodes.forEach((n) => cols[n.kind === 'entry' ? 0 : n.kind === 'specialist' ? 1 : 2].push(n))
  const compact = matchMedia('(max-width: 880px)').matches
  const height = compact
    ? Math.max(160, nodes.length * 76 + 24)
    : Math.max(320, ...cols.map((c) => c.length * 84 + 16))
  const width = compact ? 332 : cols[1].length ? 1024 : 704
  const pos = new Map()
  // Keep text and hit targets readable on a phone by routing dependencies
  // along a left margin, rather than scaling down three desktop columns.
  if (compact) cols.flat().forEach((n, i) => pos.set(n.id, { x: 72, y: 50 + 76 * i, lane: i % 6 }))
  else
    cols.forEach((col, i) =>
      col.forEach((n, j) =>
        pos.set(n.id, { x: [24, 388, width - 272][i], y: height / 2 + (j - (col.length - 1) / 2) * 84 }),
      ),
    )
  const defs = elem('defs'),
    arrow = elem('marker', {
      id: 'arrow',
      viewBox: '0 0 10 10',
      refX: 9,
      refY: 5,
      markerWidth: 6,
      markerHeight: 6,
      orient: 'auto-start-reverse',
    })
  arrow.append(elem('path', { d: 'M0 0L10 5L0 10Z', fill: 'context-stroke' }))
  defs.append(arrow)
  svg.append(defs)
  const routes = []
  const targets = new Map()
  const group = elem('g')
  svg.append(group)
  const viewportHeight = compact ? Math.min(height, 560) : height
  if (compact)
    svg.style.height =
      Math.min(640, Math.ceil(viewportHeight * Math.min(svg.clientWidth / width, 1.1))) + 'px'
  else svg.style.removeProperty('height')
  let zoom = 1,
    dx = 0,
    dy = 0,
    drag
  function draw() {
    const h = zoom === 1 && compact && fitAll ? height : viewportHeight
    svg.setAttribute(
      'viewBox',
      [dx + (width - width / zoom) / 2, dy + (h - h / zoom) / 2, width / zoom, h / zoom].join(' '),
    )
  }
  let fitAll = false
  $('fit').onclick = () => {
    fitAll = compact
    dx = 0
    dy = 0
    zoom = 1
    draw()
  }
  $('in').onclick = () => {
    zoom = fitAll ? 1 : Math.min(6, zoom * 1.3)
    fitAll = false
    draw()
  }
  $('out').onclick = () => {
    if (compact && zoom <= 1) return $('fit').click()
    zoom = Math.max(0.4, zoom / 1.3)
    draw()
  }
  svg.onpointerdown = (e) => {
    if (e.target.closest('g[role]')) return
    drag = [e.clientX, e.clientY, dx, dy]
    svg.setPointerCapture(e.pointerId)
  }
  svg.onpointermove = (e) => {
    if (!drag) return
    const ratio = svg.getScreenCTM().a
    dx = drag[2] + (drag[0] - e.clientX) / ratio
    dy = drag[3] + (drag[1] - e.clientY) / ratio
    draw()
  }
  svg.onpointerup = svg.onpointercancel = () => (drag = null)
  draw()
  for (const edge of edges) {
    const a = pos.get(edge.from),
      b = pos.get(edge.to)
    if (!a || !b) continue
    const x = a.x + 248
    let d = `M${x} ${a.y}C${x + 64} ${a.y},${b.x - 64} ${b.y},${b.x - 2} ${b.y}`
    if (compact || a.x === b.x) {
      const lane = compact ? 12 + a.lane * 8 : a.x - 20
      const direction = b.y >= a.y ? 1 : -1
      const start = a.y + direction * 8,
        end = b.y - direction * 8
      d = `M${a.x} ${start}H${lane + 8}Q${lane} ${start} ${lane} ${start + 8 * direction}V${end - 8 * direction}Q${lane} ${end} ${lane + 8} ${end}H${b.x - 2}`
    } else if (b.x - a.x > 500) {
      const y = b.y < height / 2 ? 32 : height - 32
      d = `M${x} ${a.y}C${x + 70} ${a.y},${x + 18} ${y},${x + 95} ${y}H${b.x - 95}Q${b.x - 48} ${y},${b.x - 48} ${(y + b.y) / 2}T${b.x - 2} ${b.y}`
    }
    const path = elem('path', { d, class: 'edge', 'marker-end': 'url(#arrow)' })
    routes.push({ path, edge })
    group.append(path)
  }
  let selected = null
  function trace(id) {
    for (const { path, edge } of routes) {
      const active = id === edge.from || id === edge.to
      path.classList.toggle('active', active)
      path.classList.toggle('dimmed', id !== null && !active)
    }
  }
  function select(n, g) {
    selected = n.id
    targets.forEach((target, key) => target.setAttribute('aria-pressed', key === selected))
    trace(selected)
    inspect(n, edges, () => {
      selected = null
      g.setAttribute('aria-pressed', 'false')
      trace(null)
      g.focus({ preventScroll: true })
    })
  }
  if (!nodes.length)
    group.append(elem('text', { x: 24, y: 84, fill: 'var(--soft)' }, 'No network data available'))
  for (const n of nodes) {
    const { x, y } = pos.get(n.id),
      kind = n.effect || n.kind,
      color = palette[kind] || palette.unknown
    const g = elem('g', {
      transform: `translate(${x},${y})`,
      tabindex: 0,
      role: 'button',
      'aria-label': n.name,
    })
    targets.set(n.id, g)
    g.setAttribute('aria-pressed', 'false')
    g.setAttribute('aria-controls', 'inspector')
    const title = n.name.replace(/^website_/, '')
    g.append(
      elem('rect', {
        x: 0,
        y: -32,
        width: 248,
        height: 64,
        rx: 8,
        fill: 'var(--panel)',
        'stroke-width': 1.5,
      }),
      elem('circle', { cx: 20, cy: -12, r: 4, fill: color }),
      elem('text', { x: 32, y: -7, 'font-size': 15, fill: 'var(--soft)' }, label[kind] || 'Unknown'),
      elem(
        'text',
        { x: 16, y: 16, 'font-size': 15, 'font-family': 'var(--mono)', fill: 'var(--ink)' },
        title.length > 23 ? title.slice(0, 22) + '…' : title,
      ),
    )
    g.onpointerenter = () => {
      if (selected === null) trace(n.id)
    }
    g.onpointerleave = () => trace(selected)
    g.onfocus = () => {
      if (compact && !fitAll) {
        const visibleHeight = viewportHeight / zoom
        const top = dy + (viewportHeight - visibleHeight) / 2
        if (y - 36 < top || y + 36 > top + visibleHeight) {
          dy = Math.min(height - viewportHeight, Math.max(0, y - viewportHeight / 2))
          draw()
        }
      }
      trace(n.id)
    }
    g.onblur = () => trace(selected)
    g.onclick = () => select(n, g)
    g.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        select(n, g)
      }
    }
    group.append(g)
  }
}
