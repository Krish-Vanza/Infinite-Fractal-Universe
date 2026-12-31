// Run against npm start. Set CHROMIUM_PATH to use a system browser.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 580, height: 350 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.setDefaultTimeout(150000)
    const click = (s) => page.locator(s).click()
    const ready = () => page.waitForSelector('canvas[data-ready=true]')
    const sample = () =>
      page.evaluate(() => document.querySelector('canvas').toDataURL('image/jpeg', 0.6))
    await page.goto('http://127.0.0.1:3000')
    await ready()
    const initial = await sample()
    assert.ok(initial.length > 6500)
    console.log('First frame rendered')
    await page.mouse.move(270, 165)
    await page.mouse.down()
    await page.mouse.move(310, 180)
    await page.mouse.up()
    await ready()
    const rotated = await sample()
    assert.notEqual(initial, rotated)
    await click('#plus')
    await page.waitForTimeout(800)
    await ready()
    assert.notEqual(rotated, await sample())
    console.log('Orbit and zoom change pixels')
    await click('#reset')
    await click('[data-panel=formula]')
    await page.fill('textarea', 'sin(')
    await click('#contents .primary')
    assert.ok(await page.textContent('#feedback'))
    await page.fill('textarea', 'k + 0.35 * sin(6 * r + t)')
    await click('#contents .primary')
    await ready()
    assert.notEqual(initial, await sample())
    console.log('Bad formula rejected and custom shader rendered')
    await click('#next')
    await ready()
    const landscape = await sample()
    assert.ok(landscape.length > 6500)
    await click('[data-panel=tune]')
    await page.locator('#reflection').press('Home')
    await ready()
    assert.notEqual(landscape, await sample())
    console.log('Terrain and reflections verified')
    await click('#close')
    await click('[data-panel=colors]')
    await click('#contents .choice:last-child')
    await ready()
    assert.equal(await page.getAttribute('#contents .choice:last-child', 'aria-pressed'), 'true')
    await click('#close')
    for (let i = 2; i <= 5; i++) {
      await click('#next')
      await ready()
      assert.ok((await sample()).length > 5500)
    }
    await click('#next')
    await ready()
    assert.equal(initial, await sample())
    console.log('All six worlds and palette selection verified')
    const save = async (selector, filename) => {
      const pending = page.waitForEvent('download')
      await click(selector)
      const download = await pending
      const path = await download.path()
      assert.ok((await fs.stat(path)).size > 5000)
      if (process.env.CAPTURE_DIR) await download.saveAs(process.env.CAPTURE_DIR + '/' + filename)
    }
    await save('#photo', 'still.png')
    await click('#record')
    await click('#contents .choice:nth-of-type(2)')
    await click('#contents .primary')
    await page.waitForSelector('#capture')
    await page.waitForTimeout(5500)
    await save('#stop', 'video.webm')
    console.log('PNG and video downloads verified')
    const duration = await page.evaluate(async () => {
      if (!window.VideoEncoder) return null
      const { renderClip } = await import('/video.js')
      const surface = document.createElement('canvas')
      surface.width = surface.height = 64
      const ctx = surface.getContext('2d')
      const clip = await renderClip(
        surface,
        64,
        64,
        2,
        (i) => {
          ctx.fillStyle = 'rgb(' + 5 * i + ',32,128)'
          ctx.fillRect(0, 0, 64, 64)
        },
        new AbortController().signal,
      )
      const video = document.createElement('video')
      video.src = URL.createObjectURL(clip)
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve
        video.onerror = () => reject(Error('Cannot decode clip'))
      })
      URL.revokeObjectURL(video.src)
      return video.duration
    })
    if (duration !== null) {
      assert.equal(duration, 2)
      console.log('Smooth export WebM decoded with correct duration')
    }
    assert.deepEqual(errors, [])
    assert.equal(await page.textContent('#error'), '')
  } finally {
    await browser.close()
  }
})()
