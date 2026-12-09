import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { contentSecurityPolicy, withCsp } from './src/lib/csp.ts'

// In development the browser talks to this server, which passes API calls on.
// Production sets VITE_API_URL and the browser calls the API directly.
const localApi = process.env.LOCAL_API_URL ?? 'http://localhost:8000'

export default defineConfig(({ command, mode }) => {
  // The development sign-in takes any token it is given. A production build
  // with it (say from a forgotten .env.local) must not be possible.
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  if (command === 'build' && mode === 'production' && env.VITE_AUTH_MODE === 'local') {
    throw new Error('VITE_AUTH_MODE=local is for development only; a production build refuses it.')
  }
  return { ...config, plugins: [...config.plugins, csp(env)] }
})

// Writes the Content-Security-Policy into dist/_headers (Cloudflare Pages),
// allowing exactly the API and Supabase addresses this build talks to.
function csp(env: Record<string, string | undefined>): Plugin {
  let outDir = 'dist'
  return {
    name: 'satmart-csp',
    apply: 'build',
    configResolved(resolved) {
      outDir = resolve(resolved.root, resolved.build.outDir)
    },
    async writeBundle() {
      const file = resolve(outDir, '_headers')
      const policy = contentSecurityPolicy({
        apiUrl: env.VITE_API_URL,
        supabaseUrl: env.VITE_SUPABASE_URL,
        mediaUrl: env.MEDIA_URL,
      })
      await writeFile(file, withCsp(await readFile(file, 'utf8'), policy))
    },
  }
}

const config = {
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/v1': localApi, '/media': localApi },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    // Node cannot build a request from a path alone, as a browser can.
    env: { VITE_API_URL: 'http://api.test' },
  },
}
