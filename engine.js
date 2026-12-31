import { camera } from './camera.js'
export const palettes = [
  ['Supernova', [2.05, 0.82, 0.32], [0.38, 0.19, 1.56]],
  ['Lagoon', [1.4, 0.92, 0.55], [0.03, 0.68, 0.79]],
  ['Cinder', [1.7, 0.42, 0.12], [0.64, 0.06, 0.13]],
  ['Mirage', [1.6, 0.52, 0.23], [0.68, 0.18, 0.76]],
  ['Glacier', [1.05, 1.3, 1.48], [0.1, 0.31, 0.95]],
  ['Orchid', [1.22, 0.4, 0.75], [0.35, 0.21, 0.94]],
  ['Chlorophyll', [1.34, 1.24, 0.52], [0.07, 0.78, 0.39]],
  ['Silver', [1.32, 1.32, 1.32], [0.47, 0.5, 0.56]],
]
export const worlds = [
  ['Mandelbulb', 8, 0, 0.35, 0.38],
  ['Tidal Peaks', 7, 0.3, 0, -0.035],
  ['Ember Vault', 7, 0.08, 0.45, 0.7],
  ['Dusk Valley', 5, 2, 0, -0.03],
  ['Frost Bloom', 5, 0.7, -0.15, 1.35],
  ['Menger Sponge', 3, 0, 0.39, 0.32],
]
export function preset(world) {
  let [, power, twist, yaw, pitch] = worlds[world]
  return {
    world,
    power,
    twist,
    yaw,
    pitch,
    steps: world % 2 ? 9 : world === 2 ? 14 : 32,
    lightAngle: 0.85,
    reflection: world % 2 ? 0.92 : 0.38,
    exposure: 1.15,
    palette: world === 5 ? 1 : world,
    zoom: 1,
    octaves: 0,
    position: null,
    trail: [],
    offset: [0, 0],
    speedTime: 0,
    expression: 'k',
  }
}

const vertex = `#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`
export async function engine(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
  })
  if (!gl) throw Error('This explorer needs WebGL 2. Enable hardware acceleration and reload.')
  const source = await (await fetch('./world.frag')).text()
  function shader(type, code) {
    const s = gl.createShader(type)
    gl.shaderSource(s, code)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(s)
      gl.deleteShader(s)
      throw Error(message)
    }
    return s
  }
  const vs = shader(gl.VERTEX_SHADER, vertex)
  let program, uniforms
  function compile(formula) {
    const fs = shader(gl.FRAGMENT_SHADER, source.replace('/*EXPRESSION*/', formula))
    const next = gl.createProgram()
    gl.attachShader(next, vs)
    gl.attachShader(next, fs)
    gl.linkProgram(next)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(next)
      gl.deleteProgram(next)
      throw Error(message)
    }
    if (program) gl.deleteProgram(program)
    gl.useProgram(next)
    program = next
    uniforms = {}
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(program, i)
      const location = gl.getUniformLocation(program, name)
      uniforms[name] = (value) => {
        if (value === undefined) return
        if (type === gl.FLOAT) gl.uniform1f(location, value)
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, value)
        else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, value)
        else gl.uniform1i(location, value)
      }
    }
  }
  compile('k')
  function resize(w, h) {
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
  }
  function paint(state, w, h, draft = false, probe = null) {
    gl.viewport(0, 0, w, h)
    const [, keyColor, fillColor] = palettes[state.palette]
    const args = {
      ...state,
      ...camera(state, w / h),
      resolution: [w, h],
      keyColor,
      fillColor,
      draft,
      picking: !!probe,
      pickRay: [0, 0, 0],
      ...probe,
    }
    for (const key in uniforms) uniforms[key](args[key])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function draw(state, w, h, draft = false) {
    resize(w, h)
    paint(state, w, h, draft)
  }
  // Sample depth using exactly the same geometry, including custom GLSL.
  // A separate 1x1 target leaves both the canvas and refinement strips intact.
  const probeTarget = gl.createFramebuffer(),
    depthBuffer = gl.createRenderbuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, probeTarget)
  gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuffer)
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, depthBuffer)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  function pick(state, eye, pickRay) {
    const bytes = new Uint8Array(4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, probeTarget)
    gl.disable(gl.DITHER)
    try {
      paint(state, 1, 1, false, { eye, pickRay })
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      return new DataView(bytes.buffer).getFloat32(0, true)
    } finally {
      gl.enable(gl.DITHER)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }
  }
  // Render expensive still frames in interruptible strips. Keep showing the
  // last interactive frame until every strip is ready to present together.
  const buffer = gl.createRenderbuffer(),
    target = gl.createFramebuffer()
  let row = 0
  function refine(state, w, h, budget) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target)
    if (row === 0) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer)
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h)
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, buffer)
    }
    const rows = Math.max(1, Math.floor(budget / w))
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, row, w, rows)
    paint(state, w, h)
    gl.disable(gl.SCISSOR_TEST)
    row += rows
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (row >= h) {
      resize(w, h)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target)
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      row = 0
    }
    signal()
    return row === 0
  }
  // Allow one outstanding frame so slow devices don't accumulate input lag.
  let fence
  function busy() {
    if (!fence) return false
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true
    gl.deleteSync(fence)
    fence = null
    return false
  }
  function submit(...args) {
    row = 0
    draw(...args)
    signal()
  }
  function signal() {
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
  }
  return { draw, compile, busy, submit, refine, pick }
}
