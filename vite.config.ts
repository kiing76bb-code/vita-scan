import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // GitHub Pages project site: https://<user>.github.io/vita-scan/
  base: process.env.GITHUB_ACTIONS ? '/vita-scan/' : '/',
})
