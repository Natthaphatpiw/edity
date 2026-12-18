/* eslint-disable @typescript-eslint/no-require-imports -- plain Node scripts, run without a build step */
// node build-projects.cjs <evidence dir>: probes the media, runs the web ops, writes projects/*.json
// Tools come from the environment: P4_ESBUILD and P4_PLAYWRIGHT name a module path when they are not installed here,
// P4_CHROME a Chrome binary (default: the macOS Google Chrome).
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const { buildSync } = require(process.env.P4_ESBUILD || 'esbuild')
const web = path.resolve(__dirname, '../..'), dir = process.argv[2]
const media = {}
for (const f of fs.readdirSync(dir + '/media')) {
  if (!/\.(mp4|m4a|png)$/.test(f)) continue
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', dir + '/media/' + f]))
  const v = j.streams.find(s => s.codec_type === 'video'), a = j.streams.find(s => s.codec_type === 'audio')
  const kind = f.endsWith('.png') ? 'image' : v ? 'video' : 'audio'
  const rate = v && v.avg_frame_rate ? eval(v.avg_frame_rate) : undefined
  media[f] = { kind, w: v ? v.width : 0, h: v ? v.height : 0, d: kind === 'image' ? 0 : +(+j.format.duration).toFixed(3), fps: rate, audio: !!a }
}
const out = buildSync({ absWorkingDir: web, entryPoints: [path.join(__dirname, 'projects.ts')], bundle: true, write: false, platform: 'node', format: 'cjs', tsconfig: web + '/tsconfig.json', logLevel: 'error', define: { 'process.env.NODE_ENV': '"production"' } })
const m = { exports: {} }; new Function('module', 'exports', 'require', out.outputFiles[0].text)(m, m.exports, require)
const cases = m.exports.build(media)
fs.mkdirSync(dir + '/projects', { recursive: true })
fs.writeFileSync(dir + '/projects/media-probe.json', JSON.stringify(media, null, 1))
for (const [name, c] of Object.entries(cases)) {
  fs.writeFileSync(`${dir}/projects/${name}.json`, JSON.stringify(c, null, 1))
  const mainId = c.project.tracks.find(t => t.kind === 'video').id
  const mains = c.project.clips.filter(x => x.trackId === mainId).sort((a, b) => a.start - b.start).map(x => `${x.start.toFixed(3)}+${x.duration.toFixed(3)} src ${x.trimStart}@${x.speed}`)
  console.log(name.padEnd(10), c.project.clips.length, 'clips', '|', mains.join(' , '), '|', c.exports.map(e => `${e.w}x${e.h}@${e.fps}`).join(' '))
}
