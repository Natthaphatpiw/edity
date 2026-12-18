/* eslint-disable @typescript-eslint/no-require-imports -- plain Node scripts, run without a build step */
// node ui-web.cjs <evidence dir>  E02/E03 on the web editor through its own controls: typed time, frame steps, timeline zoom
// that keeps the playhead still down to 0.000001 s, preview zoom 25% to 1600% with a pan, and the project left unchanged.
const fs = require('node:fs')
const { chromium } = require(process.env.P4_PLAYWRIGHT || 'playwright')
const dir = process.argv[2]
const spec = JSON.parse(fs.readFileSync(dir + '/projects/e02.json'))
const out = []
const note = (name, ok, detail) => { out.push({ name, ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail) }

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.P4_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    await page.route('**/p4media/**', (r) => r.fulfill({ path: dir + '/media/' + decodeURIComponent(r.request().url().split('/p4media/')[1]), contentType: 'video/mp4' }))
    await page.goto((process.env.P4_WEB || 'http://localhost:3000') + '/editor', { waitUntil: 'networkidle' })
    // the draft and its footage, where a guest's editor keeps them
    await page.evaluate(async (p) => {
      const blob = await (await fetch('/p4media/e02-15s-30.mp4')).blob()
      await new Promise((res, rej) => {
        const r = indexedDB.open('edity-media:v2:guest', 1)
        r.onupgradeneeded = () => r.result.createObjectStore('blobs')
        r.onsuccess = () => { const tx = r.result.transaction('blobs', 'readwrite'); tx.objectStore('blobs').put(blob, p.assets[0].id); tx.oncomplete = res; tx.onerror = rej }
      })
      localStorage.setItem('edity:project:v2:guest', JSON.stringify(p))
    }, spec.project)
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByRole('img', { name: 'ภาพคลิปที่กำลังตัดต่อ' }).waitFor()
    await page.waitForTimeout(1500)
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('edity:project:v2:guest')))
    const before = await saved()
    note('draft opens with its clips', before.clips.length === 3, `${before.clips.length} clips`)

    const clock = page.locator('[aria-label^="เวลาปัจจุบัน"]').first()
    const now = async () => {
      const label = await clock.getAttribute('aria-label')
      const m = label.match(/(\d+):(\d+(?:\.\d+)?)/)
      return { t: +m[1] * 60 + +m[2], text: m[0] }
    }
    // typed time
    await clock.click()
    await page.getByLabel('ไปที่เวลา').fill('5.5')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    let t = await now()
    note('typed time 5.5 goes there', Math.abs(t.t - 5.5) < 1e-6, t.text)
    // frame steps at 30 fps
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {})
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(200)
    t = await now()
    note('three frames forward = +0.1 s', Math.abs(t.t - 5.6) < 0.0005, t.text)
    await page.keyboard.press('ArrowLeft')
    await page.waitForTimeout(200)
    t = await now()
    // the clock shows as many decimals as the zoom needs (two here) and cuts the rest
    note('one frame back = -1/30 s', t.t <= 5.6 - 1 / 30 + 1e-9 && t.t > 5.6 - 1 / 30 - 0.01, t.text)
    await page.getByRole('button', { name: 'ไปข้างหน้าหนึ่งเฟรม' }).click()
    t = await now()
    note('the step button matches the key', Math.abs(t.t - 5.6) < 0.0005, t.text)

    // timeline zoom keeps the playhead where it is on screen
    const head = page.locator('[data-tl-scroll] div.bg-ed-text.rounded-\\[4px\\]').first()
    const x0 = (await head.boundingBox()).x
    const zin = page.getByRole('button', { name: 'ซูมเข้า', exact: true })
    let presses = 0
    const trail = []
    while (presses < 80 && await zin.isEnabled()) { await zin.click(); presses++; trail.push(+((await head.boundingBox()).x - x0).toFixed(2)) }
    console.log('drift per press', JSON.stringify(trail))
    await page.waitForTimeout(300)
    const x1 = (await head.boundingBox()).x
    const tick = await page.locator('[aria-label^="ความละเอียดของเวลา"]').first().getAttribute('aria-label')
    t = await now()
    note('zoom in to the finest step keeps the playhead still', Math.abs(x1 - x0) <= 1.5, `${presses} presses, x ${x0.toFixed(1)} -> ${x1.toFixed(1)}, ${tick}, clock ${t.text}`)
    note('finest step is 0.000001 s', /0\.000001/.test(tick), tick)
    // ctrl + wheel over the playhead
    await page.getByRole('button', { name: 'ให้ทั้งคลิปพอดีความกว้างจอ' }).click()
    await page.waitForTimeout(300)
    const h0 = await head.boundingBox()
    await page.mouse.move(h0.x + 5, h0.y + 60)
    for (let i = 0; i < 6; i++) { await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control'); await page.waitForTimeout(60) }
    await page.waitForTimeout(300)
    const h1 = await head.boundingBox()
    note('ctrl + wheel over the playhead keeps it under the pointer', Math.abs(h1.x - h0.x) <= 2, `x ${h0.x.toFixed(1)} -> ${h1.x.toFixed(1)}`)

    // preview zoom and pan
    const canvas = page.getByRole('img', { name: 'ภาพคลิปที่กำลังตัดต่อ' })
    const fit = await canvas.boundingBox()
    const zoom = page.getByLabel('ซูมจอพรีวิว', { exact: true })
    const sizes = {}
    for (const z of ['16', '1']) {
      await zoom.selectOption(z)
      await page.waitForTimeout(250)
      const b = await canvas.boundingBox()
      sizes[z] = +(b.width / fit.width).toFixed(3)
    }
    const zout = page.getByRole('button', { name: 'ซูมจอพรีวิวออก' })
    let outs = 0
    while (outs < 20 && await zout.isEnabled()) { await zout.click(); outs++ }
    await page.waitForTimeout(250)
    sizes.min = +((await canvas.boundingBox()).width / fit.width).toFixed(3)
    note('preview 1600% and 25%', sizes['16'] > 15.5 && sizes['16'] < 16.5 && Math.abs(sizes.min - 0.25) < 0.02, JSON.stringify(sizes))
    await zoom.selectOption('4')
    await page.waitForTimeout(250)
    await page.getByRole('button', { name: 'มือ ลากเพื่อเลื่อนภาพ' }).click()
    const p0 = await canvas.boundingBox()
    const stage = await page.locator('canvas').first().evaluate((el) => { const r = el.parentElement.parentElement.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
    await page.mouse.move(stage.x, stage.y)
    await page.mouse.down()
    await page.mouse.move(stage.x + 120, stage.y + 60, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(250)
    const p1 = await canvas.boundingBox()
    note('hand drags the picture', Math.abs(p1.x - p0.x - 120) < 4 && Math.abs(p1.y - p0.y - 60) < 4, `moved ${(p1.x - p0.x).toFixed(1)}, ${(p1.y - p0.y).toFixed(1)}`)
    await zoom.selectOption('1')
    await page.waitForTimeout(250)
    const back = await canvas.boundingBox()
    note('fit puts the picture back', Math.abs(back.x - fit.x) < 1 && Math.abs(back.width - fit.width) < 1, `x ${back.x.toFixed(1)} w ${back.width.toFixed(1)}`)
    await page.waitForTimeout(1200)
    const after = await saved()
    const same = JSON.stringify(after.clips) === JSON.stringify(before.clips)
    note('zooming, panning and stepping change nothing in the project', same, same ? 'clips identical' : 'clips differ')

    // split, undo, redo
    await clock.click()
    await page.getByLabel('ไปที่เวลา').fill('2')
    await page.keyboard.press('Enter')
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {})
    await page.getByRole('button', { name: 'แยก' }).click()
    await page.waitForTimeout(900)
    const split = (await saved()).clips.length
    await page.keyboard.press('Meta+z')
    await page.waitForTimeout(900)
    const undone = (await saved()).clips.length
    await page.keyboard.press('Meta+Shift+z')
    await page.waitForTimeout(900)
    const redone = (await saved()).clips.length
    note('split, undo and redo', split === 4 && undone === 3 && redone === 4, `${split} -> ${undone} -> ${redone}`)
    await page.screenshot({ path: dir + '/sheets/web-editor-after-ui-checks.png' })
  } finally {
    fs.writeFileSync(dir + '/logs/web-ui.json', JSON.stringify(out, null, 1))
    await browser.close()
  }
})().catch((e) => { console.error(e); process.exitCode = 1 })
