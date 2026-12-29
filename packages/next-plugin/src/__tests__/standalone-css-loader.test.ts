import { expect, it, mock } from 'bun:test'

import devupUICssLoader, { resetInit, setWasmForTesting } from '../css-loader'

// Loading the real package also reads files. Keep this test outside the
// suite that mocks the file system for the entire loader lifecycle.
it('loads and reuses the standalone compiler without an override', () => {
  setWasmForTesting(undefined)
  const callback = mock()
  const context = {
    callback,
    getOptions: () => ({
      engine: 'wasm',
      watch: true,
      sheetFile: 'missing/standalone-sheet.json',
      classMapFile: 'missing/standalone-class.json',
      fileMapFile: 'missing/standalone-file.json',
      themeFile: 'missing/standalone-theme.json',
    }),
    resourcePath: 'devup-ui.css',
  } as unknown as ThisParameterType<typeof devupUICssLoader>
  try {
    for (let i = 0; i < 2; i++) {
      devupUICssLoader.call(context, Buffer.from('input'), '')
      expect(callback.mock.calls[i][0]).toBeNull()
      expect(typeof callback.mock.calls[i][1]).toBe('string')
    }
  } finally {
    resetInit()
  }
})
