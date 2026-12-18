/* eslint-disable @typescript-eslint/no-require-imports -- plain Node scripts, run without a build step */
// node web-run.cjs <evidence dir> [case ...]   exports each Phase 4 project with the web editor's own export, in Chrome,
// on the local editor page (so its video fonts are there). Writes exports/web/<case>-<w>x<h>-<fps>.mp4 and logs/web-run.json.
// "recovery" as a case runs E06: a cancelled export, then the same export again, and a project whose media is missing.
const fs = require('node:fs'), path = require('node:path')
const { chromium } = require(process.env.P4_PLAYWRIGHT || 'playwright')
const { build } = require(process.env.P4_ESBUILD || 'esbuild')
const web = path.resolve(__dirname, '../..'), dir = process.argv[2]
const wanted = process.argv.slice(3)
const cases = (wanted.length ? wanted : fs.readdirSync(dir + '/projects').filter(f => /^e0\d.*\.json$/.test(f)).map(f => f.slice(0, -5)))
fs.mkdirSync(dir + '/exports/web', { recursive: true })

;(async () => {
  const bundle = await build({
    absWorkingDir: web, bundle: true, write: false, platform: 'browser', tsconfig: web + '/tsconfig.json', logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_API_URL': '"http://localhost:8787"' },
    stdin: { resolveDir: web, loader: 'ts', contents: `
import { exportProject } from './src/lib/editor/export'
// the editor's font families, as this page registered them
const keys: Record<string, RegExp> = { 'noto-sans-thai': /noto.?sans.?thai/i, kanit: /kanit/i, prompt: /prompt/i, mitr: /mitr/i, itim: /itim/i, sriracha: /sriracha/i, 'chakra-petch': /chakra.?petch/i, pridi: /pridi/i }
async function fonts() {
  const names = [...new Set([...(document.fonts as any)].map((f: FontFace) => f.family.replace(/["']/g, '')))]
  const out: Record<string, string> = {}
  for (const [k, re] of Object.entries(keys)) {
    const f = names.find((x) => re.test(x) && !/fallback/i.test(x))
    out[k] = f ? '"' + f + '"' : 'sans-serif'
    if (f) await Promise.all(['400', '500', '600', '700', '800'].map((w) => document.fonts.load(w + ' 40px "' + f + '"', 'กขคabc').catch(() => [])))
  }
  return out
}
const urls: string[] = []
async function load(spec: any, drop = false) {
  const p = structuredClone(spec.project)
  for (const a of p.assets) {
    if (drop && a.kind === 'video') {
      // a new id, so nothing the page already read for this file can stand in for it
      const old = a.id
      a.id = old + '_gone'
      for (const c of p.clips) if (c.assetId === old) c.assetId = a.id
      a.url = '/p4media/none.mp4'
      continue
    }
    const blob = await (await fetch('/p4media/' + a.name)).blob()
    a.url = URL.createObjectURL(blob)
    urls.push(a.url)
  }
  return p
}
function done() { while (urls.length) URL.revokeObjectURL(urls.pop()!) }
;(window as any).p4fonts = fonts
;(window as any).p4export = async (spec: any, e: any, name: string) => {
  const p = await load(spec)
  const f = await fonts()
  const mem0 = (performance as any).memory?.usedJSHeapSize ?? 0
  let peak = mem0
  const watch = setInterval(() => { peak = Math.max(peak, (performance as any).memory?.usedJSHeapSize ?? 0) }, 100)
  const t0 = performance.now()
  try {
    const r = await exportProject(p, { width: e.w, height: e.h, fps: e.fps, quality: 'high' }, f, () => {})
    const ms = performance.now() - t0
    const bytes = new Uint8Array(await r.blob.arrayBuffer())
    for (let i = 0; i < bytes.length; i += 1 << 22) {
      let s = ''
      const part = bytes.subarray(i, i + (1 << 22))
      for (let j = 0; j < part.length; j += 0x8000) s += String.fromCharCode(...part.subarray(j, j + 0x8000))
      await (window as any).p4save(name + '.' + r.ext, btoa(s), i === 0)
    }
    return { ext: r.ext, bytes: bytes.length, ms: Math.round(ms), heap_mb: Math.round((peak - mem0) / 1e6), fonts: f['noto-sans-thai'] }
  } finally { clearInterval(watch); done() }
}
;(window as any).p4recover = async (spec: any, e: any) => {
  const out: any = {}
  // cancel part way, then the same export again
  const p = await load(spec)
  const ac = new AbortController()
  let seen = 0
  try {
    await exportProject(p, { width: e.w, height: e.h, fps: e.fps, quality: 'high' }, await fonts(), (x) => { seen = x; if (x > 0.3) ac.abort() }, ac.signal)
    out.cancel = 'finished anyway'
  } catch (err: any) { out.cancel = 'stopped at ' + Math.round(seen * 100) + '%: ' + (err?.name || '') + ' ' + String(err?.message || err).slice(0, 80) }
  try {
    const r = await exportProject(p, { width: e.w, height: e.h, fps: e.fps, quality: 'high' }, await fonts(), () => {})
    out.retry = 'ok ' + r.blob.size + ' bytes'
  } catch (err: any) { out.retry = 'failed: ' + String(err?.message || err).slice(0, 120) }
  done()
  // the footage is gone: the export must stop and say so, not write black frames
  const q = await load(spec, true)
  try { await exportProject(q, { width: e.w, height: e.h, fps: e.fps, quality: 'high' }, await fonts(), () => {}); out.missing = 'exported (wrong)' }
  catch (err: any) { out.missing = 'refused: ' + String(err?.message || err).slice(0, 120) }
  return out
}
` },
  })
  const browser = await chromium.launch({ headless: true, executablePath: process.env.P4_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--no-first-run', '--disable-background-networking', '--enable-precise-memory-info'] })
  const log = fs.existsSync(dir + '/logs/web-run.json') ? JSON.parse(fs.readFileSync(dir + '/logs/web-run.json')) : {}
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 160)) })
    await page.exposeFunction('p4save', (file, b64, first) => {
      const target = dir + '/exports/web/' + file
      if (first) fs.writeFileSync(target, Buffer.from(b64, 'base64')); else fs.appendFileSync(target, Buffer.from(b64, 'base64'))
    })
    await page.route('**/p4media/**', (r) => {
      const name = decodeURIComponent(r.request().url().split('/p4media/')[1])
      const file = dir + '/media/' + name
      if (!fs.existsSync(file)) return r.fulfill({ status: 404, body: '' })
      r.fulfill({ path: file, contentType: name.endsWith('.png') ? 'image/png' : name.endsWith('.m4a') ? 'audio/mp4' : 'video/mp4' })
    })
    await page.goto((process.env.P4_WEB || 'http://localhost:3000') + '/editor', { waitUntil: 'networkidle', timeout: 120000 })
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    console.log('fonts', JSON.stringify(await page.evaluate(() => window.p4fonts())))
    for (const c of cases) {
      if (c === 'recovery') {
        const spec = JSON.parse(fs.readFileSync(dir + '/projects/e02.json'))
        const r = await page.evaluate(([s]) => window.p4recover(s, { w: 360, h: 640, fps: 30 }), [spec])
        log.recovery = r
        console.log('recovery', JSON.stringify(r))
        continue
      }
      const spec = JSON.parse(fs.readFileSync(dir + '/projects/' + c + '.json'))
      for (const e of spec.exports) {
        const name = `${c}-${e.w}x${e.h}-${e.fps}`
        const r = await page.evaluate(([s, x, n]) => window.p4export(s, x, n), [spec, e, name])
        log[name] = r
        console.log(name, JSON.stringify(r))
      }
    }
  } finally {
    fs.mkdirSync(dir + '/logs', { recursive: true })
    fs.writeFileSync(dir + '/logs/web-run.json', JSON.stringify(log, null, 1))
    await browser.close()
  }
})().catch((e) => { console.error(e); process.exitCode = 1 })
