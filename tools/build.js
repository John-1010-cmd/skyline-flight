import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'

const files = {
  'manifest.webmanifest': 'application/manifest+json',
  'icon-180.png': 'image/png',
  'icon-192.png': 'image/png',
  'icon-512.png': 'image/png',
}
const preview = process.argv.includes('--preview')

// Inline the renderer, styles, and art so that the flight also works from file://.
async function bundle() {
  const [html, css, mobile, license, result] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('src/style.css', 'utf8'),
    readFile('src/mobile.css', 'utf8'),
    readFile('node_modules/three/LICENSE', 'utf8'),
    build({
      entryPoints: ['src/boot.js'],
      bundle: true,
      minify: true,
      write: false,
      target: 'es2020',
      format: 'iife',
      legalComments: 'inline',
      logLevel: 'warning',
    }),
  ])
  return html
    .replace(
      /<link rel="stylesheet" href="src\/style.css">\s*<link rel="stylesheet" href="src\/mobile.css">/,
      () => '<style>' + css + '\n' + mobile + '</style>',
    )
    .replace(
      /<!-- development-entry -->[\s\S]*?<!-- \/development-entry -->/,
      () => '<!--\n' + license + '\n-->\n<script>' + result.outputFiles[0].text + '</script>',
    )
}

if (process.argv.includes('--cards')) {
  const result = await build({ entryPoints: ['tools/bake-fleet.js'], bundle: true, write: false })
  await mkdir('.npm-cache', { recursive: true })
  await writeFile(
    '.npm-cache/cards.html',
    '<!doctype html><meta charset="utf-8"><body style="background:#537893"><script>' +
      result.outputFiles[0].text +
      '</script>',
  )
  console.log('Open .npm-cache/cards.html in a desktop browser to preview and save the fleet art.')
} else if (process.argv.includes('--serve') || preview) {
  let port = Number(process.env.PORT || (preview ? 4318 : 4317))
  const server = createServer(async (request, response) => {
    const path = request.url.split('?')[0].slice(1)
    if (Object.hasOwn(files, path) || (path === 'sw.js' && preview)) {
      try {
        const body = await readFile((preview ? 'dist/' : 'public/') + path)
        response
          .writeHead(200, { 'Content-Type': files[path] || 'text/javascript', 'Cache-Control': 'no-cache' })
          .end(body)
      } catch {
        response.writeHead(404).end()
      }
      return
    }
    if (path && path !== 'index.html') {
      response.writeHead(404).end()
      return
    }
    try {
      const html = preview ? await readFile('dist/index.html') : await bundle()
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(html)
    } catch (error) {
      console.error(error)
      response.writeHead(500, { 'Content-Type': 'text/plain' }).end(error.message)
    }
  })
  server.on('error', (error) => {
    if (error.code !== 'EADDRINUSE' || process.env.PORT || port >= 4327) throw error
    server.listen(++port, '127.0.0.1')
  })
  server.on('listening', () => console.log('Skyline  http://127.0.0.1:' + port))
  server.listen(port, '127.0.0.1')
} else {
  await mkdir('dist', { recursive: true })
  const html = (await bundle()).replace(
    '<head>',
    '<head>\n  <meta name="skyline-build" content="production">',
  )
  const worker = await readFile('public/sw.js', 'utf8')
  const hash = createHash('sha256').update(html).update(worker)
  for (const name of Object.keys(files)) {
    const file = await readFile('public/' + name)
    hash.update(file)
    await writeFile('dist/' + name, file)
  }
  await writeFile('dist/sw.js', worker.replace('__VERSION__', hash.digest('hex').slice(0, 20)))
  await writeFile('dist/index.html', html)
  console.log('dist/index.html · ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB')
}
