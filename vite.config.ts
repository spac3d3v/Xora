import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  // index.html at the root belongs to the website, so the app's page is app.html.
  build: { rollupOptions: { input: 'app.html' } },
})
