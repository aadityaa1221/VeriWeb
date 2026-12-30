// The imprint is a visual aid only. The verifier compares the complete digests.
// Each hex digit sets one inner tick. The rest of the curves are a guilloché
// derived from the same digits, with no network requests or random state.
const turn = Math.PI * 2
const { sin, cos } = Math
const point = (x, y) => x.toFixed(2) + ' ' + y.toFixed(2)
const polar = (angle, radius) => point(sin(angle) * radius, -cos(angle) * radius)
const repeat = (n, format) => Array.from({ length: n }, (_, i) => format(i)).join('')

function plate(digits) {
  const teeth = 12 + (digits[0] % 6)
  const secondary = 6 + (digits[1] % 4)
  // Draw one petal at a time with cubic arcs so paths scale to print size.
  function band(count, waves, base, depth, shift, expansion) {
    return repeat(count, (i) => {
      const u = i / (count - 1)
      const offset = shift * u
      const radius = base + expansion * u
      const step = turn / waves
      return (
        'M' +
        polar(offset, radius) +
        repeat(waves, (j) => {
          const t = j * step + offset
          const crown = radius + depth
          return (
            'C' +
            polar(t + step * 0.12, radius + depth * 0.6) +
            ' ' +
            polar(t + step * 0.15, crown) +
            ' ' +
            polar(t + step * 0.5, crown) +
            'C' +
            polar(t + step * 0.85, crown) +
            ' ' +
            polar(t + step * 0.88, radius + depth * 0.6) +
            ' ' +
            polar(t + step, radius)
          )
        }) +
        'Z'
      )
    })
  }
  const outer = band(32, teeth, 64, 26 + digits[2] * 0.42, (turn / teeth) * 1.18, 10)
  const middle = band(21, secondary, 47, 25, (-turn / secondary) * 0.92, 10)
  const inner = band(14, teeth * 2, 41, 11, (turn / teeth) * 0.45, 3)
  const ticks = repeat(
    64,
    (i) => 'M' + polar((i * turn) / 64, 29) + 'L' + polar((i * turn) / 64, 31 + digits[i] * 0.48),
  )
  return `<g id="manifest-plate" fill="none" stroke="currentColor" stroke-width=".64">
    <path d="${outer}"/><path d="${middle}" stroke-width=".76"/><path d="${inner}"/>
    <circle r="40"/><circle r="27" stroke-width="1.2"/><path stroke-width="1.6" d="${ticks}"/>
  </g>`
}

function ribbon(digits) {
  // Each strand follows the same two bends, with a phase shift across the fan.
  return repeat(32, (i) => {
    const u = i / 31
    const phase = u * Math.PI * 1.5
    const lift = digits[62] - digits[63]
    return `M-246 ${-30 + 60 * u}
     C-192 ${-74 + 188 * u} -188 ${-108 + 65 * u + lift} -144 ${-26 * cos(phase) + lift}
     S-96 ${75 - 125 * u} -68 ${56 - 112 * u}`
  })
}

export function imprint(hash) {
  if (!/^[a-f0-9]{64}$/i.test(hash)) return ''
  const digits = Array.from(hash, (c) => parseInt(c, 16))
  return `<svg viewBox="-260 -112 520 224" aria-hidden="true" focusable="false">
    <g stroke="currentColor" fill="none">
      <path opacity=".56" d="M-251 -80h10m-5 -5v10M241 -80h10m-5 -5v10M-251 80h10m-5 -5v10M241 80h10m-5 -5v10"/>
      <path id="wave" d="${ribbon(digits)}" stroke-width=".72" opacity=".84"/>
      <use href="#wave" transform="rotate(180)"/>
    </g>
    ${plate(digits)}
    <g transform="translate(-18 -18) scale(1.5)" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
      <path d="M2.5 10a9.5 9.5 0 0 1 19 .5m-19 3v1m3 3c.8-2.4.5-4.6.5-7a6 6 0 0 1 12 0q0 5 1 7m2-5v2M8.4 20c.9-3.3.6-6.4.6-9a3 3 0 1 1 6 0c0 3.2-.2 6 1.1 9M12 11q.3 6-.5 10"/>
    </g>
  </svg>`
}
