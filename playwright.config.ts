import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testIgnore: ['**/landing-dev.spec.ts', '**/binding/package/*.test.mjs'],
  snapshotPathTemplate:
    '{snapshotDir}/{testFileDir}/{testFileName}-snapshots/{arg}-{platform}{ext}',
  fullyParallel: true,
  // CI compares against the checked-in baselines and never writes one
  updateSnapshots: process.env.CI ? 'none' : 'missing',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : 4,
  reporter: 'html',
  timeout: 60_000,
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.01,
    },
  },
  use: {
    baseURL: 'http://localhost:3099',
    // The English pages redirect a browser that prefers a translated language,
    // so pin the language instead of inheriting the machine's.
    locale: 'en-US',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: [
            '--font-render-hinting=none',
            '--disable-font-subpixel-positioning',
            '--disable-skia-runtime-opts',
            '--disable-lcd-text',
          ],
        },
      },
    },
  ],
  webServer: {
    // LANDING_BUILD_MODE=next runs the same suite against the CI-only Next
    // build, which keeps @devup-ui/next-plugin's Turbopack production path
    // gated by these assertions and pixels.
    command: process.env.CI
      ? 'node e2e/serve-static.mjs 3099'
      : `bun run --filter landing ${process.env.LANDING_BUILD_MODE === 'next' ? 'build:next' : 'build'} && node e2e/serve-static.mjs 3099`,
    // The landing renders the frozen e2e/fixtures/benchmark-results.json, so a
    // benchmark refresh on main never changes a screenshot. CI sets the same
    // variable on the landing builds it serves here.
    env: { LANDING_BENCHMARK_DATA: 'fixture' },
    url: 'http://localhost:3099',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'pipe',
  },
})
