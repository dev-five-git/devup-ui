import { DevupUI } from '@devup-ui/vite-plugin'
import { reactRouter } from '@react-router/dev/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [DevupUI(), reactRouter()],
})
