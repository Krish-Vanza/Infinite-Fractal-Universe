import test from 'node:test'
import assert from 'node:assert/strict'
import { parseFormula } from '../formula.js'
import { orbit, zoomAt, camera, ray, address, spongeFrame, MAX_ZOOM } from '../camera.js'
import { preset, worlds, palettes } from '../engine.js'

test('scalar language respects precedence and guards division', () => {
  assert.equal(parseFormula('x+y*z'), '(x+(y*z))')
  assert.equal(parseFormula('x / -y'), '(x/denominator((-y)))')
  assert.match(parseFormula('k+pow(sin(r*t),2.5)'), /pow\(max\(abs\(sin/)
  assert.equal(parseFormula('PI'), '3.14159265')
})
test('reject malformed, unbounded or non-mathematical input', () => {
  for (const s of [
    '',
    'x**y',
    't+',
    'k; discard',
    'void main(){}',
    'r=0',
    'sin(y,z)',
    'cos(x',
    'console.log()',
    'x+'.repeat(120) + 'y',
    '10001',
  ])
    assert.throws(() => parseFormula(s))
})
const near = (a, b, e = 1e-10) => assert.ok(Math.abs(a - b) < e, a + ' vs ' + b)
test('fixed focal length, the same picked point and inverse distance through 128x', () => {
  const s = preset(0),
    anchor = [0.12, -0.08],
    view = camera(s, 1.6)
  const d = ray(view, anchor),
    target = view.eye.map((v, i) => v + d[i] * 2.9)
  let probes = 0
  for (let k = 1; k <= 12; k++) {
    zoomAt(s, 1, anchor, 1.6, () => {
      probes++
      return 2.9
    })
    const observed = camera(s, 1.6)
    near(observed.focal, view.focal)
    assert.equal(s.zoom, 2 ** k)
    observed.eye.forEach((v, i) => near(v + (d[i] * 2.9) / s.zoom, target[i]))
  }
  assert.equal(probes, 1)
  assert.equal(zoomAt(s, 2, anchor, 1.6), 'limit')
  assert.equal(s.zoom, MAX_ZOOM)
  zoomAt(s, -12, anchor, 1.6)
  assert.deepEqual(camera(s, 1.6), view)
})
test('misses stay stationary and changing focus preserves the return path', () => {
  const s = preset(0),
    start = camera(s, 1)
  assert.equal(
    zoomAt(s, 1, [1, 1], 1, () => 0),
    'miss',
  )
  assert.deepEqual(camera(s, 1), start)
  zoomAt(s, 2, [0, 0], 1, () => 2.8)
  const mid = camera(s, 1)
  zoomAt(s, 3, [0.2, 0], 1, () => 0.55)
  zoomAt(s, -3, [0, 0], 1)
  assert.deepEqual(camera(s, 1), mid)
  orbit(s, 0.35, 0.2)
  zoomAt(s, -2, [0, 0], 1)
  camera(s, 1).eye.forEach((v, i) => near(v, start.eye[i]))
})
test('the chosen sponge point survives every ternary subdivision', () => {
  for (let i = 0; i < 200; i++) {
    const a = address(i)
    const digit = Math.floor(a * 3)
    assert.ok(digit === 0 || digit === 2)
    near(3 * a - digit, address(i + 1))
    if (i % 2 === 0) assert.ok(a >= 0.25 && a <= 0.75)
  }
})
test('rebase retains the same ternary cells and bounds the sampling footprint', () => {
  for (const i of [0, 1, 20, 1000, 10000]) {
    const boundary = Math.log2(2.3) + 5 + (i + 1) * Math.log2(9)
    const before = spongeFrame(boundary - 1e-8),
      after = spongeFrame(boundary + 1e-8)
    assert.equal(after.level, before.level + 2)
    assert.deepEqual(before.addresses.slice(4), after.addresses.slice(0, -4))
    near(before.side * 2 ** 2e-8, after.side * 9, 1e-8)
    assert.ok(
      after.side * Math.min(...after.addresses.slice(0, 2).map((v) => Math.min(v, 1 - v))) >= 8,
    )
  }
  const s = preset(5)
  zoomAt(s, 1024)
  assert.ok(Number.isFinite(camera(s, 1).spongeSide))
  assert.equal(s.octaves, 1024)
  zoomAt(s, -1024)
  assert.equal(s.octaves, 0)
})
test('each world has valid independent defaults', () => {
  for (const i of worlds.keys()) {
    const s = preset(i)
    assert.ok(palettes[s.palette])
    assert.notEqual(s.offset, preset(i).offset)
    assert.equal(parseFormula(s.expression), 'k')
  }
})
