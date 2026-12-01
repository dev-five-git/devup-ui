import react from '@astrojs/react'
import { DevupUI } from '@devup-ui/vite-plugin'
import { defineConfig } from 'astro/config'

export default defineConfig({
  integrations: [react()],
  vite: { plugins: [DevupUI()] },
})
