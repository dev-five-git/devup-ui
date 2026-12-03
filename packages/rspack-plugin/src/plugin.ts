import {
  DevupUIWebpackPlugin,
  type DevupUIWebpackPluginOptions,
} from '@devup-ui/webpack-plugin'
import type { Compiler, RspackPluginInstance } from '@rspack/core'

export type DevupUIRspackPluginOptions = DevupUIWebpackPluginOptions

type WebpackCompiler = Parameters<DevupUIWebpackPlugin['apply']>[0]

/**
 * Devup UI for Rspack.
 *
 * Rspack implements the Webpack plugin and loader APIs the Webpack plugin
 * uses (`compiler.webpack`, `processAssets`, `needAdditionalPass`, loader
 * options and dependencies), so this runs the same plugin and loaders against
 * the Rspack compiler and only declares the Rspack plugin type.
 */
export class DevupUIRspackPlugin implements RspackPluginInstance {
  private readonly plugin: DevupUIWebpackPlugin

  constructor(options: Partial<DevupUIRspackPluginOptions> = {}) {
    this.plugin = new DevupUIWebpackPlugin(options)
  }

  apply(compiler: Compiler): void {
    // Rspack's compiler implements the Webpack compiler API the plugin uses;
    // the two type declarations come from unrelated packages
    this.plugin.apply(compiler as unknown as WebpackCompiler)
  }
}
