import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0', // Ensure Vite listens for connections from outside the container
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://backend:8000', // Connect directly to the backend service name in Docker
        changeOrigin: true,
      },
    },
  },
})
