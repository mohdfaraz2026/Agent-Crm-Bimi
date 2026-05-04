import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5051',
        changeOrigin: true,
      },
      '/upload': {
        target: 'http://localhost:5051',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:5051',
        changeOrigin: true,
      },
      '/public': {
        target: 'http://localhost:5051',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:5051',
        ws: true,
        changeOrigin: true,
      }
    },
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
})
