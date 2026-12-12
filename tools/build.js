import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'

// Inline the renderer, styles, and art so that the flight also works from file://.
async function bundle() {
  const [html, css, license, result] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('src/style.css', 'utf8'),
    readFile('node_modules/three/LICENSE', 'utf8'),
    build({
      entryPoints: ['src/main.js'],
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
    .replace('<link rel="stylesheet" href="src/style.css">', () => '<style>' + css + '</style>')
    .replace(
      /<!-- development-entry -->[\s\S]*?<!-- \/development-entry -->/,
      () => '<!--\n' + license + '\n-->\n<script>' + result.outputFiles[0].text + '</script>',
    )
}

if (process.argv.includes('--serve')) {
  let port = Number(process.env.PORT || 4317)
  const server = createServer(async (request, response) => {
    if (!['/', '/index.html'].includes(request.url.split('?')[0])) {
      response.writeHead(404).end()
      return
    }
    try {
      const html = await bundle()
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
  const html = await bundle()
  await writeFile('dist/index.html', html)
  console.log('dist/index.html · ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB')
}
