import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  ...(process.env.VERCEL_ENV === 'preview' && {
    define: {
      'import.meta.env.VITE_BACKEND_URL': 'window.location.origin',
    },
  }),
  plugins: [react()],
  server: {
    port: 3000,
  },
  resolve: {
    alias: {
      '@': './src',
    },
  },
  build: {
    rollupOptions: {
      output: {
        globals: {
          jsqr: 'jsqr',
        },
      },
    },
  },
})
