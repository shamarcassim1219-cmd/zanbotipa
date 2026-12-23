// zanebot.online: serves the pages, hands out the app files from Cloudflare's nearest data centre (/get/...), and closes the whole site while it is paused in Shamar (Control > Website).
// The switch is kept by the bot server; the server also refuses every request of the web app meanwhile, so an old copy of a
// page that is still open (or saved, or changed with F12) cannot do anything either.
const BOT = 'https://bot.zanebot.online'
const KEEP = 'https://zanebot.online/__site-state'   // only a key in Cloudflare's own memory, not a page
let seen = { off: false, message: '' }, at = 0

async function siteState(ctx) {
  if (Date.now() - at < 5000) return seen
  try {
    const r = await fetch(BOT + '/api/site', { signal: AbortSignal.timeout(3000), headers: { accept: 'application/json' } })
    const j = await r.json()
    if (!r.ok || typeof j.off !== 'boolean') throw new Error('no answer')
    if (j.off !== seen.off || j.message !== seen.message || !at) {
      ctx.waitUntil(caches.default.put(KEEP, new Response(JSON.stringify(j), { headers: { 'cache-control': 'public, max-age=2592000' } })).catch(() => {}))
    }
    seen = { off: j.off, message: String(j.message || '') }
    at = Date.now()
  } catch {
    // the bot server does not answer: what was true last stays true (a pause does not end by itself)
    if (!at) { const c = await caches.default.match(KEEP).catch(() => null); if (c) { const j = await c.json(); seen = { off: j.off === true, message: String(j.message || '') } } }
    at = Date.now() - 3000
  }
  return seen
}

// ---------- the app files ----------
// GitHub keeps the releases, but its file servers are far away and slow for many phones. The first person who asks for a version
// brings it into Cloudflare's memory near them; everybody after that gets it from there. A download that broke off goes on where it was.
const APK = 'https://github.com/shamarcassim1219-cmd/VideoSaver/releases/download'
const IPA = 'https://github.com/shamarcassim1219-cmd/zanbotipa/releases'
const NEWEST = 'https://vidro-license.shamarcassim05.workers.dev/api/app-update?app=msbot'
let newest = { path: '', at: 0 }
/** The newest APK, by the same answer the app itself goes by. Asked at most once a minute. */
async function newestApk() {
  if (Date.now() - newest.at < 60_000) return newest.path
  try {
    const j = await (await fetch(NEWEST, { signal: AbortSignal.timeout(6000) })).json()
    if (j.code > 0 && /^[\d.]+$/.test(j.name)) newest = { path: `/get/Zanebot-${j.name}-${j.code}.apk`, at: Date.now() }
  } catch { newest.at = Date.now() - 50_000 }
  return newest.path
}
async function appFile(request, path) {
  let from = '', name = '', m
  if (path === '/get/Zanebot.apk') path = await newestApk()
  if ((m = /^\/get\/Zanebot-(\d+(?:\.\d+){1,3})-(\d{1,6})(-arm64|-arm32)?\.apk$/.exec(path))) {
    name = `Zanebot-${m[1]}.apk`
    from = `${APK}/msbot-v${m[1]}-${m[2]}/Zanebot-${m[1]}${m[3] ? m[3] + '.pkg' : '.apk'}`
  } else if (path === '/get/Zanebot.ipa') {   // always the newest one: GitHub says which that is
    name = 'Zanebot.ipa'
    const r = await fetch(`${IPA}/latest/download/Zanebot.ipa`, { method: 'HEAD', redirect: 'manual' })
    const to = /\/releases\/download\/(ios-v[\d.]+-\d+)\/Zanebot\.ipa$/.exec(r.headers.get('location') || '')
    if (to) from = `${IPA}/download/${to[1]}/Zanebot.ipa`
  }
  if (!from) return new Response('Not found', { status: 404 })
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 })
  const cache = caches.default, key = 'https://zanebot.online/__file/' + encodeURIComponent(from.slice(18))
  const ask = () => cache.match(new Request(key, { headers: request.headers.has('range') ? { range: request.headers.get('range') } : {} }))
  let hit = await ask()
  if (!hit) {
    const r = await fetch(from)
    if (!r.ok || !r.body) return new Response('Not found', { status: r.status === 404 ? 404 : 502, headers: { 'cache-control': 'no-store' } })
    const h = { 'content-type': name.endsWith('.apk') ? 'application/vnd.android.package-archive' : 'application/octet-stream', 'cache-control': 'public, max-age=2592000', etag: r.headers.get('etag') || `"${from.length}-${r.headers.get('content-length')}"`, 'accept-ranges': 'bytes' }
    if (r.headers.get('content-length')) h['content-length'] = r.headers.get('content-length')
    try { await cache.put(key, new Response(r.body, { headers: h })); hit = await ask() } catch { hit = null }
    if (!hit) return Response.redirect(from, 302)   // could not be kept here: straight from GitHub
  }
  const out = new Response(request.method === 'HEAD' ? null : hit.body, hit)
  out.headers.set('content-disposition', `attachment; filename="${name}"`)
  out.headers.set('x-content-type-options', 'nosniff')
  return out
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const pausedPage = (text) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="30"><meta name="robots" content="noindex"><title>Zanebot</title><style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#F4F1EA;color:#18231F;text-align:center}
main{padding:28px;max-width:420px}.z{width:84px;height:84px;border-radius:26px;background:#1B7F5A;color:#fff;font-weight:800;font-size:40px;line-height:84px;margin:0 auto 22px}h1{font-size:26px;margin:0 0 8px}p{color:#5B6661;font-size:16.5px;line-height:1.5;margin:0}
@media(prefers-color-scheme:dark){body{background:#0E1412;color:#EAF1ED}p{color:#A9B7B0}}</style></head><body><main><div class="z">Z</div><h1>Zanebot</h1><p>${esc(text)}</p></main></body></html>`

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname
    if (path.startsWith('/get/')) return appFile(request, path)   // updates of the app go on while the website is paused
    const s = await siteState(ctx)
    if (s.off) {
      return new Response(request.method === 'HEAD' ? null : pausedPage(s.message || 'We will be back soon.'), { status: 503, headers: {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '300', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" } })
    }
    const r = await env.ASSETS.fetch(request)
    // the web app must never go out without its locks (they come from _headers; this is the second lock)
    if ((path === '/app' || path === '/app.html') && r.ok && !r.headers.has('content-security-policy')) {
      const x = new Response(r.body, r)
      x.headers.set('content-security-policy', "frame-ancestors 'none'")
      x.headers.set('x-frame-options', 'DENY')
      return x
    }
    return r
  },
}
