import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import fs from 'node:fs'

// 接收前端推送的备份，写入项目 backups/ 文件夹
const localBackupPlugin = () => {
  const attach = (middlewares) => {
    middlewares.use('/__backup', (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405
        return res.end()
      }
      let body = ''
      req.on('data', (chunk) => (body += chunk))
      req.on('end', () => {
        try {
          const { filename, data } = JSON.parse(body)
          const safeName =
            String(filename || '').replace(/[^\w.-]/g, '') || 'expense-backup.json'
          const dir = path.resolve(__dirname, 'backups')
          fs.mkdirSync(dir, { recursive: true })
          fs.writeFileSync(path.join(dir, safeName), JSON.stringify(data, null, 2))
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: true, file: `backups/${safeName}` }))
        } catch (err) {
          res.statusCode = 500
          res.end(JSON.stringify({ ok: false, error: String(err) }))
        }
      })
    })
  }
  return {
    name: 'local-monthly-backup',
    configureServer: (server) => attach(server.middlewares),
    configurePreviewServer: (server) => attach(server.middlewares),
  }
}

export default defineConfig({
  plugins: [react(), localBackupPlugin()],
  cacheDir: '/tmp/vite-cache-expense',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5175,
    strictPort: true,
    open: true,
  },
})
