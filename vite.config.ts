import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// In development the browser talks to this server, which passes API calls on.
// Production sets VITE_API_URL and the browser calls the API directly.
const localApi = process.env.LOCAL_API_URL ?? 'http://localhost:8000'

export default defineConfig({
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
})
