import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo, /api se redirige al backend para que frontend y API compartan
// origen (la cookie de sesión funciona igual que en producción detrás de nginx).
const proxyApi = {
  '/api': {
    target: 'http://localhost:4000',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: proxyApi },
  preview: { proxy: proxyApi },
})
