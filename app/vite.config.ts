import path from 'path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Link previews need an absolute image URL. Vercel provides the domain at build time.
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL
process.env.VITE_SITE_URL ??= domain ? `https://${domain}` : ''

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Forward /api to the FastAPI server
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
})
