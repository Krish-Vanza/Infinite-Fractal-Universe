// Exercise WebGL depth and pixel output independently of the UI.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage()
    await page.route('**/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }))
    await page.goto('http://127.0.0.1:3000')
    const report = await page.evaluate(async () => {
      const { engine, preset } = await import('/engine.js')
      const { camera, ray, zoomAt } = await import('/camera.js')
      const canvas = document.createElement('canvas')
      const gpu = await engine(canvas)
      const state = preset(0),
        anchor = [0, 0],
        aspect = 1.5
      const w = 96,
        h = 64
      const snapshot = (s) => {
        gpu.draw(s, w, h)
        const pixels = new Uint8Array(w * h * 4)
        const gl = canvas.getContext('webgl2')
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        return pixels
      }
      const diff = (a, b) => a.reduce((sum, x, i) => sum + Math.abs(x - b[i]), 0) / a.length
      const start = snapshot(state)
      const depths = []
      for (const zoom of [1, 32, 64, 128, 256, 1024, 4096]) {
        zoomAt(state, Math.log2(zoom / state.zoom), anchor, aspect, gpu.pick)
        const pose = camera(state, aspect)
        const t = gpu.pick(state, pose.eye, ray(pose, anchor))
        const pixels = snapshot(state)
        depths.push({ zoom: state.zoom, t, shift: diff(start, pixels) })
      }
      zoomAt(state, -12, anchor, aspect, gpu.pick)
      const reverse = diff(start, snapshot(state))
      const sponge = preset(5)
      const at = (scale) => {
        sponge.octaves = scale
        return snapshot(sponge)
      }
      const boundary = Math.log2(2.3 * 288)
      const seam = diff(at(boundary - 1e-8), at(boundary + 1e-8))
      const deep = diff(at(1024), at(1025))
      return { depths, reverse, seam, deep }
    })
    console.table(report.depths)
    const original = report.depths[0].t
    assert.ok(original > 2.4 && original < 3.85)
    for (const { zoom, t, shift } of report.depths) {
      assert.ok(
        Math.abs(t * zoom - original) < original * 0.02,
        'Distance must scale with approach',
      )
      if (zoom > 1) assert.ok(shift > 10, 'Overview reappeared')
    }
    assert.equal(report.depths.at(-1).zoom, 4096)
    assert.equal(report.reverse, 0)
    assert.ok(report.seam < 1)
    assert.ok(report.deep > 5)
    console.log('Same target, reversible approach, continuous rebase, distinct deep sponge views')
  } finally {
    await browser.close()
  }
})()
