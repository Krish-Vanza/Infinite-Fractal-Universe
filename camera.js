// World-space pinhole camera. Distances and path endpoints stay in double
// precision until sent to the shader. The scene itself uses highp floats.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))
export const MAX_ZOOM = 4096

export function basis({ yaw, pitch }) {
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(pitch),
    d = Math.sin(pitch)
  return {
    right: [a, 0, b],
    up: [-b * d, c, a * d],
    forward: [b * c, d, -a * c],
  }
}

export function camera(state, aspect) {
  const axes = basis(state)
  if (state.world === 5) {
    const data = spongeFrame(state.octaves)
    return {
      ...axes,
      eye: axes.forward.map((v) => -v),
      focal: 1.03 * Math.min(1, 1.1 * aspect),
      spongeSide: data.side,
      'addressXY[0]': data.addresses,
    }
  }
  const home = state.world % 2 ? [0, 0.58, 4.5] : axes.forward.map((v) => -3.85 * v)
  const fit = state.world % 2 ? 1 : 1.15 * Math.min(1, 1.14 * aspect)
  const focal = 1.03 * fit * Math.min(1, state.zoom)
  return { ...axes, eye: state.position ?? home, focal }
}

export function ray({ right, up, forward, focal }, anchor) {
  const dir = forward.map((v, i) => v * focal + right[i] * anchor[0] + up[i] * anchor[1])
  const length = Math.hypot(...dir)
  return dir.map((v) => v / length)
}

export function resetCamera(state) {
  Object.assign(state, { position: null, zoom: 1, octaves: 0, trail: [], offset: [0, 0] })
}

// A segment is a real line from the current eye to the first intersection
// on a selected ray. Changing target adds a new segment. Reverse travel uses
// the same segments, including when the mouse has moved since zooming in.
export function zoomAt(state, amount, anchor, aspect, pick) {
  if (state.world === 5) {
    state.octaves = Math.max(-1, state.octaves + amount)
    return null
  }
  const cap = state.world % 2 ? 512 : MAX_ZOOM
  const next = clamp(state.zoom * 2 ** amount, 0.54, cap)
  if (next === state.zoom) return next === cap ? 'limit' : null
  // Undo local look rotations as we return to the original orbit.
  if (next < state.zoom && state.trail.length) {
    const first = state.trail[0]
    const a = clamp((1 / next - 1 / state.zoom) / (1 - 1 / state.zoom), 0, 1)
    state.yaw += (first.yaw - state.yaw) * a
    state.pitch += (first.pitch - state.pitch) * a
  }
  if (next <= 1) {
    state.position = null
    state.trail = []
    state.zoom = next
    return null
  }
  const path = state.trail
  while (path.length && next <= path.at(-1).scale) path.pop()
  const pixel = anchor.map((v, i) => v + state.offset[i])
  const key = [...pixel, state.yaw, state.pitch, aspect].join(',')
  let segment = path.at(-1)
  if (amount > 0 && (!segment || segment.key !== key)) {
    const scale = Math.max(1, state.zoom)
    const view = camera({ ...state, zoom: scale }, aspect)
    const direction = ray(view, pixel)
    const depth = pick(state, view.eye, direction)
    if (!Number.isFinite(depth) || depth <= 0) return 'miss'
    if (depth < 0.00004) return 'limit'
    segment = {
      key,
      scale,
      yaw: state.yaw,
      pitch: state.pitch,
      origin: view.eye,
      vector: direction.map((v) => v * depth),
    }
    path.push(segment)
  }
  const fraction = 1 - segment.scale / next
  state.position = segment.origin.map((v, i) => v + fraction * segment.vector[i])
  state.zoom = next
  return next === cap ? 'limit' : null
}

export function orbit(state, dx, dy) {
  if (state.world === 5) {
    state.yaw = clamp(state.yaw - dx, -1.31, 1.31)
    state.pitch = clamp(state.pitch + dy, -1.31, 1.31)
  } else if (state.world % 2 || state.position) {
    // Once inside the bounding sphere, look around from the current eye.
    state.yaw += dx
    state.pitch = clamp(state.pitch - dy, -1.56, 1.56)
  } else {
    state.yaw -= dx
    state.pitch = clamp(state.pitch + dy, -1.56, 1.56)
  }
}

// On the front of a Menger sponge, both coordinates remain in the
// Cantor set. Aligned Thue-Morse digit pairs are 02 or 20 in base three.
// Every two levels the selected point is in [1/4,3/4] on both axes.
export function address(level) {
  let result = 0
  for (let j = 34; j >= 0; j--) {
    let n = level + j,
      parity = 0
    while (n > 0) {
      parity = (parity + (n % 2)) % 2
      n = Math.floor(n / 2)
    }
    result = (result + 2 * parity) / 3
  }
  return result
}

// Measure lengths in camera-to-target distances. Drop a pair of ancestor
// levels only when the retained cube contains the entire sampled footprint.
// This keeps high-order ternary digits out of float32 arithmetic.
export function spongeFrame(octaves) {
  const logSide = octaves - Math.log2(2.3)
  const pairs = Math.max(0, Math.floor((logSide - 5) / Math.log2(9)))
  const side = 2 ** (logSide - pairs * Math.log2(9))
  const level = 2 * pairs
  const addresses = []
  for (let i = 0; i < 16; i++) addresses.push(address(level + i), address(level + i + 6))
  return { side, level, addresses }
}
