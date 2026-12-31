import { engine, worlds, preset, palettes } from './engine.js'
import { parseFormula } from './formula.js'
import { renderClip, fps } from './video.js'
import { icon } from './icons.js'
import { zoomAt, orbit, clamp, resetCamera } from './camera.js'

const $ = (selector) => document.querySelector(selector)
const canvas = $('canvas'),
  panel = $('#panel'),
  content = $('#contents')
const names = ['Auto orbit', 'Surface dive', 'Flyby']
let state = preset(0),
  mode = 0,
  playing = false,
  clock = 0,
  speed = 1
let gpu,
  last = 0,
  dirty = false,
  refineAt = 1,
  pixels = 420000,
  sent = 0
let zoomLeft = 0,
  anchor = [0, 0],
  toastTimer,
  recorder,
  recordingSize
const pointers = new Map()

document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)))
worlds.forEach(([name], i) => {
  const b = document.createElement('button')
  b.setAttribute('aria-label', name)
  b.style.backgroundImage = 'url(assets/world' + i + '.webp)'
  b.onclick = () => selectWorld(i)
  $('#worlds').append(b)
})
function identify() {
  $('h1').textContent = worlds[state.world][0]
  $('#index strong').textContent = '0' + (state.world + 1)
  $('#tips').lastChild.textContent =
    state.world === 5 ? 'Scroll into nested cubes' : 'Scroll toward a surface'
  Array.from($('#worlds').children).forEach((button, i) =>
    button.setAttribute('aria-pressed', i === state.world),
  )
}
identify()
function toast(message) {
  clearTimeout(toastTimer)
  $('#toast').hidden = false
  $('#toast').textContent = message
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 1800)
}
function fail(error) {
  $('#error').textContent = error.message
  $('#error').hidden = false
}
function selectWorld(index) {
  close()
  play(false)
  if (state.expression !== 'k') gpu.compile('k')
  state = preset((index + worlds.length) % worlds.length)
  clock = zoomLeft = 0
  identify()
  invalidate()
}
function invalidate() {
  dirty = true
  canvas.dataset.ready = 'false'
  refineAt = performance.now() + 250
}
function play(value) {
  playing = value
  $('#play i').innerHTML = icon(playing ? 'pause' : 'play')
  $('#play').title = (playing ? 'Pause' : 'Play') + ' motion (Space)'
  $('#play').setAttribute('aria-label', playing ? 'Pause motion' : 'Play motion')
  invalidate()
}
function travel(amount, point = [0, 0]) {
  if (!gpu) return
  const aspect = recordingSize ? recordingSize[0] / recordingSize[1] : innerWidth / innerHeight
  const status = zoomAt(state, amount, point, aspect, gpu.pick)
  if (status) {
    zoomLeft = 0
    if (mode === 1 && playing && !exportJob && !recorder) play(false)
    if (!exportJob && !recorder)
      toast(status === 'limit' ? 'Precision limit reached' : 'Aim at a surface to move closer')
  }
}
function animate(dt) {
  const delta = dt * speed
  if (mode === 0) {
    if (state.world % 2 || state.position)
      state.yaw += 0.1 * (Math.sin(clock + delta) - Math.sin(clock))
    else state.yaw += delta * 0.18
  } else if (mode === 1) {
    travel(delta * 0.55)
  } else {
    const swing = Math.sin((clock + delta) * 0.42) - Math.sin(clock * 0.42)
    orbit(state, swing * (state.world % 2 ? 0.35 : 1.2), swing * 0.11)
    state.offset[0] += swing * 0.065
  }
  state.speedTime += delta
  clock += delta
}

function frame(now) {
  requestAnimationFrame(frame)
  if (exportJob || gpu.busy()) return
  const dt = Math.max(0, Math.min(0.18, (now - last) / 1000))
  last = now
  if (sent) {
    const delay = now - sent
    pixels = clamp(pixels * (delay > 50 ? 0.68 : delay < 24 ? 1.07 : 1), 46000, 1450000)
    sent = 0
  }
  if (playing) animate(dt)
  if (Math.abs(zoomLeft) > 0.001) {
    const step = zoomLeft * (1 - Math.exp(-dt * 14))
    zoomLeft -= step
    travel(step, anchor)
    invalidate()
  }
  const moving = playing || dirty || pointers.size > 0
  if (!moving && (!refineAt || now < refineAt)) return
  const depth = $('#depth')
  depth.hidden = state.zoom === 1 && state.octaves === 0
  depth.textContent =
    state.world === 5
      ? '2^' + state.octaves.toFixed(2) + '×'
      : state.zoom.toLocaleString('en-US', { maximumFractionDigits: state.zoom < 10 ? 2 : 1 }) + '×'
  const scale = Math.min(
    devicePixelRatio,
    Math.sqrt((moving ? pixels : 3500000) / (innerWidth * innerHeight)),
  )
  const [w, h] = recordingSize || [Math.round(innerWidth * scale), Math.round(innerHeight * scale)]
  if (moving || recorder) {
    gpu.submit(state, w, h, !recorder)
    if (!recorder) sent = now
    if (!moving) refineAt = 0
  } else if (gpu.refine(state, w, h, Math.min(pixels, 140000))) {
    refineAt = 0
    canvas.dataset.ready = 'true'
  }
  dirty = false
  // The opening artwork is the same view pre-rendered from the shader.
  if (moving || !refineAt) canvas.style.opacity = 1
}
function zoom(amount, x = innerWidth / 2, y = innerHeight * (state.world % 2 ? 0.5 : 0.463)) {
  if (playing && !recorder) play(false)
  zoomLeft = clamp(zoomLeft + amount, -5, 5)
  anchor = [(x - innerWidth / 2) / innerHeight, (state.world % 2 ? 0.5 : 0.463) - y / innerHeight]
}
canvas.onwheel = (e) => {
  e.preventDefault()
  zoom(-clamp(e.deltaY * (e.deltaMode ? 18 : 1), -250, 250) * 0.003, e.clientX, e.clientY)
}
canvas.onpointerdown = (e) => {
  close()
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, e)
}
canvas.onpointermove = (e) => {
  const prev = pointers.get(e.pointerId)
  if (!prev) return
  if (pointers.size === 2) {
    const other = Array.from(pointers.values()).find((v) => v.pointerId !== e.pointerId)
    const distance = (p) =>
      Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY))
    zoom(
      Math.log2(distance(e) / distance(prev)),
      (e.clientX + other.clientX) / 2,
      (e.clientY + other.clientY) / 2,
    )
  } else {
    const dx = e.clientX - prev.clientX,
      dy = e.clientY - prev.clientY
    const scale = 1 / innerHeight
    if (e.shiftKey || e.buttons === 2) {
      state.offset[0] -= dx * scale
      state.offset[1] += dy * scale
    } else orbit(state, dx * scale * 3.3, dy * scale * 3.3)
    invalidate()
  }
  pointers.set(e.pointerId, e)
}
canvas.onlostpointercapture = (e) => {
  pointers.delete(e.pointerId)
  invalidate()
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.ondblclick = (e) => zoom(1.25, e.clientX, e.clientY)
$('#plus').onclick = () => zoom(0.7)
$('#minus').onclick = () => zoom(-0.7)
$('#prev').onclick = () => selectWorld(state.world - 1)
$('#next').onclick = () => selectWorld(state.world + 1)
$('#reset').onclick = () => {
  close()
  play(false)
  const { yaw, pitch } = preset(state.world)
  resetCamera(state)
  Object.assign(state, { yaw, pitch })
  zoomLeft = clock = 0
  toast('View reset')
}
window.onresize = invalidate
function full() {
  if (document.fullscreenElement) return document.exitFullscreen()
  if (!document.documentElement.requestFullscreen)
    return toast('Fullscreen is unavailable in this browser')
  document.documentElement
    .requestFullscreen()
    .catch(() => toast('Open in a new tab for fullscreen'))
}
$('#fullscreen').onclick = full
document.onfullscreenchange = () => {
  $('#fullscreen i').innerHTML = icon(document.fullscreenElement ? 'exit' : 'fullscreen')
}
window.onkeydown = (e) => {
  if (e.key === 'Escape') {
    if (recorder || exportJob) stop()
    else close()
    return
  }
  if (
    e.target.matches('textarea,input,select') ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    recorder ||
    exportJob
  )
    return
  switch (e.key.toLowerCase()) {
    case 'arrowleft':
      $('#prev').click()
      break
    case 'arrowright':
      $('#next').click()
      break
    case '+':
    case '=':
      zoom(0.7)
      break
    case '-':
      zoom(-0.7)
      break
    case 'r':
      $('#reset').click()
      break
    case 'f':
      full()
      break
    case ' ':
      if (e.target.matches('button')) return
      e.preventDefault()
      play(!playing)
      break
  }
}

function close() {
  panel.hidden = true
  document.querySelectorAll('[data-panel]').forEach((b) => b.setAttribute('aria-expanded', 'false'))
}
function button(title, action, style = 'action') {
  const b = document.createElement('button')
  b.className = style
  b.textContent = title
  b.onclick = action
  content.append(b)
  return b
}
function slider(title, key, min, max, step) {
  const value = key === 'speed' ? speed : state[key]
  const label = document.createElement('label')
  label.htmlFor = key
  label.innerHTML = title + '<output>' + Number(value.toFixed(2)) + '</output>'
  const input = document.createElement('input')
  Object.assign(input, { id: key, type: 'range', min, max, step, value })
  input.oninput = () => {
    label.lastChild.value = input.value
    if (key === 'speed') speed = +input.value
    else {
      if (['power', 'twist', 'steps'].includes(key) && state.position) resetCamera(state)
      state[key] = +input.value
    }
    invalidate()
  }
  content.append(label, input)
}
function settings() {
  if (state.world === 5) {
    content.innerHTML =
      '<p>The Menger sponge removes the seven central cubes at each level. Scroll or play Surface dive to follow one fixed point through nested scales.</p>'
  } else {
    slider('Power', 'power', 3, 13, state.world % 2 ? 0.05 : 1)
    slider('Twist', 'twist', -3.14, 3.14, 0.01)
    slider('Iterations', 'steps', 3, state.world % 2 ? 9 : state.world === 2 ? 14 : 64, 1)
  }
  slider('Light angle', 'lightAngle', -3.14, 3.14, 0.01)
  slider('Reflections', 'reflection', 0, 1, 0.01)
  slider('Exposure', 'exposure', 0.25, 2.5, 0.01)
  button('Restore world defaults', () => selectWorld(state.world))
}
function choices(options, active, onChoice) {
  options.forEach((name, i) => {
    const b = button(
      name,
      () => {
        onChoice(i)
        content
          .querySelectorAll('.choice')
          .forEach((el) => el.setAttribute('aria-pressed', el === b))
      },
      'choice',
    )
    b.setAttribute('aria-pressed', i === active)
  })
}
function colors() {
  choices(
    palettes.map((p) => p[0]),
    state.palette,
    (i) => {
      state.palette = i
      invalidate()
    },
  )
  Array.from(content.children).forEach((el, i) => {
    const swatch = document.createElement('b')
    const css = (c) =>
      'rgb(' + c.map((v) => Math.round(Math.min(255, Math.sqrt(v) * 224))).join(',') + ')'
    swatch.style.background =
      'linear-gradient(115deg,' + css(palettes[i][1]) + ',' + css(palettes[i][2]) + ')'
    el.prepend(swatch)
  })
}
function formula() {
  const terrain = state.world % 2 && state.world !== 5
  const target =
    state.world === 5
      ? 'Color the surface with a scalar expression. The Menger construction stays fixed.'
      : terrain
        ? 'Warp the terrain coordinates before the noise passes.'
        : state.world === 2
          ? 'Rotate each fold before sorting its axes.'
          : 'Add an angular offset to every Mandelbulb iteration.'
  content.innerHTML =
    '<p>' +
    target +
    '</p><textarea maxlength="200" spellcheck="false" aria-label="Math expression"></textarea><div class="examples"></div><p id="feedback" role="alert"></p><p><code>x y z</code> position · <code>r</code> radius · <code>p</code> power<br><code>k</code> twist · <code>t</code> motion time' +
    (terrain ? '' : ' · <code>n</code> iteration') +
    '<br><code>+ − * / sin cos abs pow sqrt pi</code></p>'
  const field = $('textarea')
  field.value = state.expression
  const samples = {
    Default: 'k',
    Ripple: 'k + 0.35 * sin(6 * r + t)',
    Spiral: 'k + 2 * z + cos(y + t)',
  }
  for (const [name, value] of Object.entries(samples)) {
    $('.examples').append(
      button(
        name,
        () => {
          field.value = value
          field.focus()
          $('#feedback').textContent = ''
        },
        '',
      ),
    )
  }
  function apply() {
    try {
      gpu.compile(parseFormula(field.value))
      if (state.position) resetCamera(state)
      state.expression = field.value
      invalidate()
      close()
      toast('Formula applied')
    } catch (error) {
      $('#feedback').textContent = error.message
    }
  }
  button('Apply formula', apply, 'primary')
  field.onkeydown = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) apply()
  }
}
function motion() {
  choices(names, mode, (i) => {
    mode = i
    $('#motion span').textContent = names[i]
    clock = 0
    play(true)
  })
  slider('Speed', 'speed', 0.1, 3, 0.1)
  const hint = document.createElement('p')
  hint.textContent =
    state.world === 5
      ? 'Surface dive follows a fixed point through successive sponge levels.'
      : 'Surface dive approaches the center of the view and stops at the precision limit.'
  content.append(hint)
  if (state.world !== 5) {
    button('Dive into the Menger sponge', () => {
      selectWorld(5)
      mode = 1
      $('#motion span').textContent = names[mode]
      play(true)
    })
  }
}
function open(name) {
  const same = !panel.hidden && panel.classList.contains(name)
  close()
  if (same) return
  panel.className = 'glass ' + name
  content.replaceChildren()
  const tools = {
    tune: ['Adjust world', settings],
    colors: ['Color palette', colors],
    formula: ['Formula editor', formula],
    motion: ['Camera motion', motion],
    record: ['Cinematic recording', recordMenu],
  }
  $('h2').textContent = tools[name][0]
  tools[name][1]()
  panel.hidden = false
  panel.scrollTop = 0
  document.querySelector('[data-panel="' + name + '"]').setAttribute('aria-expanded', 'true')
}
$('#record').dataset.panel = 'record'
document
  .querySelectorAll('[data-panel]')
  .forEach((el) => (el.onclick = () => open(el.dataset.panel)))
$('#close').onclick = close
$('#play').onclick = (e) => {
  play(!playing)
  e.currentTarget.blur()
}

function save(blob, extension) {
  if (!blob?.size) return toast('Capture failed. Try a lower resolution.')
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download =
    'Fracta-' + worlds[state.world][0].replace(' ', '-') + '-' + Date.now() + '.' + extension
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
$('#photo').onclick = () => {
  if (!gpu) return
  close()
  const scale = Math.min(2, Math.sqrt(4100000 / (innerWidth * innerHeight)))
  gpu.draw(state, Math.round(innerWidth * scale), Math.round(innerHeight * scale))
  canvas.toBlob((blob) => save(blob, 'png'))
  toast('Capturing image…')
}
let timer, previousPlay, previousMode, exportJob
function recordMenu() {
  if (!window.MediaRecorder || !canvas.captureStream) {
    content.innerHTML =
      '<p>Canvas recording is unavailable here. Try a recent version of Chrome or Firefox.</p>'
    return
  }
  let path = mode
  content.innerHTML =
    '<p>Capture the artwork without controls. Stop at any time to save a silent video.</p>'
  choices([...names, 'Manual control'], path, (i) => (path = i))
  slider('Speed', 'speed', 0.1, 3, 0.1)
  const sizes = document.createElement('select')
  sizes.setAttribute('aria-label', 'Video resolution')
  sizes.innerHTML =
    '<option value="0">Adaptive resolution</option><option value="720">HD · 720p</option><option value="1080">Full HD · 1080p</option>'
  content.append(sizes)
  const timing = document.createElement('select')
  timing.setAttribute('aria-label', 'Recording mode')
  timing.innerHTML =
    '<option value="0">Live recording</option>' +
    [5, 10, 20]
      .map((s) => '<option value="' + s + '">Smooth export · 24 fps · ' + s + 's</option>')
      .join('')
  if (window.VideoEncoder) content.append(timing)
  const startButton = button(
    'Start recording',
    () => {
      if (+timing.value) offline(path, +sizes.value, +timing.value)
      else start(path, +sizes.value)
    },
    'primary action',
  )
  timing.onchange = () => {
    const smooth = +timing.value > 0
    startButton.textContent = smooth ? 'Render clip' : 'Start recording'
    content.querySelector('p').textContent = smooth
      ? 'Renders every frame for smooth playback. This can take several minutes.'
      : 'Capture the artwork without controls. Stop at any time to save a silent video.'
  }
  const manual = content.querySelectorAll('.choice')[3]
  manual.addEventListener('click', () => {
    timing.value = '0'
    timing.onchange()
  })
  content
    .querySelectorAll('.choice')
    .forEach((b, i) => b.addEventListener('click', () => (timing.disabled = i === 3)))
}
function dimensions(quality) {
  const ratio = innerWidth / innerHeight
  const h = 2 * Math.round((quality || Math.sqrt(clamp(pixels, 92000, 1440000) / ratio)) / 2)
  return [2 * Math.round(h * ratio * 0.5), h]
}
async function offline(path, quality, seconds) {
  if (!gpu || exportJob) return
  canvas.style.opacity = 1
  const [w, h] = dimensions(quality)
  exportJob = new AbortController()
  previousPlay = playing
  previousMode = mode
  mode = path
  close()
  document.body.classList.add('recording', 'offline')
  $('#capture').hidden = false
  $('time').textContent = 'Preparing…'
  try {
    const clip = await renderClip(
      canvas,
      w,
      h,
      seconds,
      async (i, total) => {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        if (i > 0) animate(1 / fps)
        gpu.draw(state, w, h)
        $('time').textContent = i + 1 + ' / ' + total
      },
      exportJob.signal,
    )
    save(clip, 'webm')
  } catch (e) {
    toast(e.message)
  } finally {
    exportJob = null
    document.body.classList.remove('offline')
    finish()
  }
}
function start(path, quality) {
  if (!gpu) return
  canvas.style.opacity = 1
  let stream
  try {
    recordingSize = dimensions(quality)
    gpu.draw(state, ...recordingSize)
    stream = canvas.captureStream(30)
    const mimeType = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4',
    ].find((f) => MediaRecorder.isTypeSupported(f))
    if (!mimeType) throw Error('Unsupported video format')
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 10000000 })
    const parts = []
    rec.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data)
    }
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      save(new Blob(parts, { type: mimeType }), mimeType.includes('mp4') ? 'mp4' : 'webm')
      if (recorder === rec) finish()
    }
    rec.onerror = () => {
      toast('The video encoder stopped. Try a lower resolution.')
      finish()
    }
    rec.start(1000)
    recorder = rec
    previousPlay = playing
    previousMode = mode
    mode = path
    play(path !== 3)
    close()
    document.body.classList.add('recording')
    $('#capture').hidden = false
    $('time').textContent = '00:00'
    const started = performance.now()
    timer = setInterval(() => {
      const secs = Math.floor((performance.now() - started) / 1000)
      $('time').textContent = [Math.floor(secs / 60), secs % 60]
        .map((x) => String(x).padStart(2, '0'))
        .join(':')
    }, 250)
  } catch (error) {
    stream?.getTracks().forEach((t) => t.stop())
    recordingSize = null
    toast('Recording failed. Try adaptive resolution or another browser.')
    invalidate()
  }
}
function finish() {
  clearInterval(timer)
  document.body.classList.remove('recording')
  $('#capture').hidden = true
  recordingSize = recorder = null
  mode = previousMode
  play(previousPlay)
}
function stop() {
  exportJob?.abort()
  if (recorder?.state === 'recording') recorder.stop()
}
$('#stop').onclick = stop
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  stop()
  fail(Error('Graphics context lost. Reload this page to restart.'))
})
try {
  canvas.style.opacity = 0
  gpu = await engine(canvas)
  if (innerWidth < innerHeight) dirty = true
  requestAnimationFrame(frame)
} catch (error) {
  fail(error)
}
