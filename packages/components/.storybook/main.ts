import { DevupUI } from '@devup-ui/vite-plugin'
import type { StorybookConfig } from '@storybook/react-vite'
import { mergeConfig } from 'vite'

const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-onboarding'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  // Storybook 11 reads component props through the TypeScript compiler API,
  // which TypeScript 7 does not ship, so docgen uses the side-by-side TS 6.
  typescript: {
    docgenSpecifier: '@typescript/typescript6',
  },

  viteFinal(config) {
    return mergeConfig(config, {
      plugins: [DevupUI()],
    })
  },
}
export default config
