import { createServer } from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = await realpath(fileURLToPath(new URL('../public', import.meta.url)))
const entry = resolve(root, '../index.html')
const types = {'.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.png':'image/png', '.json':'application/json', '.svg':'image/svg+xml'}
export function serve(port = 0) {
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') throw Error()
      let path = decodeURIComponent(new URL(req.url,'http://localhost').pathname)
      if (path === '/app') path = '/'
      else if (path.startsWith('/app/')) path = path.slice(4)
      if (!['/','/index.html'].includes(path) && !path.startsWith('/public/')) throw Error()
      const file = await realpath(resolve(root, '..', '.' + (path === '/' ? '/index.html' : path)))
      const mime = types[extname(file)]
      if ((file !== entry && !file.startsWith(root + sep)) || typeof mime !== 'string') throw Error()
      const body = await readFile(file)
      res.writeHead(200, {'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
      res.end(body)
    } catch {
      res.writeHead(404).end('File unavailable')
    }
  })
  return new Promise((ready, reject) => {
    server.once('error',reject)
    server.listen(port,'127.0.0.1',() => ready(server))
  })
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = await serve(Number(process.env.PORT || 5173))
  console.log('Open http://127.0.0.1:' + server.address().port + '/')
}
