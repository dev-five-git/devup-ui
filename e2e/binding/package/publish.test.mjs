import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

import { targets } from './matrix.mjs'
import { packageDirectory, packageName, verifyTarball } from './pack.mjs'
import { readJson, root, sha256 } from './provenance.mjs'
import {
  publishSelected,
  verifyBundle,
  verifySource,
  waitForRegistry,
} from './publish.mjs'

// Dispatcher UNIT fixtures, not foreign build evidence. Only npm/IO is injected.
function fixture(row) {
  const files = { 'bun.lock': 'lock-bytes', 'package.json': 'manifest-bytes' }
  const source = {
    commit: 'merge-source',
    tree: 'merge-tree',
    dirty: false,
    files,
    digest: sha256(JSON.stringify(files)),
  }
  const packs = [undefined, ...targets].map((item) => ({
    name: packageName(item),
    version: '0.1.1',
    file: item ? `${item.suffix}.tgz` : 'binding.tgz',
    integrity: `sha512-${item?.suffix || 'root'}`,
    ...(item ? { suffix: item.suffix, image: { sha256: item.suffix } } : {}),
  }))
  const bundle = {
    schema: 1,
    status: 'verified',
    mode: 'FULL nine-pack',
    run: '123/1',
    source,
    packs,
    receipts: targets.map((item) => ({
      status: 'built',
      run: '123/1',
      source,
      row: item,
      image: { sha256: item.suffix },
      original: { sha256: item.suffix },
    })),
  }
  const calls = []
  const io = {
    source: () => structuredClone(source),
    inspect: (file) =>
      structuredClone(
        packs.find((pack) => file === resolve(root, 'bundle', pack.file)),
      ),
    manifest: () => ({ name: packageName(row), version: '0.1.1' }),
    registry: (pack) => {
      calls.push(['registry', pack.name])
      return {
        name: pack.name,
        version: pack.version,
        dist: { integrity: pack.integrity },
      }
    },
    publish: (file) => calls.push(['publish', file]),
  }
  const options = {
    mode: 'publish',
    bundle,
    directory: resolve(root, 'bundle'),
    run: '123/1',
    cwd: join(root, packageDirectory(row)),
    env: {
      GITHUB_ACTIONS: 'true',
      GITHUB_EVENT_NAME: 'push',
      GITHUB_REF: 'refs/heads/main',
      GITHUB_REPOSITORY: 'dev-five-git/devup-ui',
      GITHUB_RUN_ATTEMPT: '2',
      GITHUB_WORKFLOW_REF:
        'dev-five-git/devup-ui/.github/workflows/publish.yml@refs/heads/main',
      ACTIONS_ID_TOKEN_REQUEST_URL: 'https://oidc.invalid',
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'injected',
    },
  }
  return { options, io, calls }
}

test('publishes only the selected absolute tarball when a sibling is selected', () => {
  // Given
  const { options, io, calls } = fixture(targets[3])
  // When
  const result = publishSelected(options, io)
  // Then
  assert.deepEqual(calls, [
    ['publish', resolve(options.directory, `${targets[3].suffix}.tgz`)],
  ])
  assert.equal(result.integrity, `sha512-${targets[3].suffix}`)
})
test('requires eight registry integrities before root publication on a release-only retry', () => {
  // Given: attempt2 still consumes original123/1 payloads, not a rebuilt bundle.
  const { options, io, calls } = fixture()
  // When
  publishSelected(options, io)
  // Then
  assert.deepEqual(calls, [
    ...targets.map((row) => ['registry', packageName(row)]),
    ['publish', resolve(options.directory, 'binding.tgz')],
  ])
})
test('performs only local verification when dry-run is selected without authority', () => {
  // Given
  const { options, io, calls } = fixture()
  // When
  const result = publishSelected({ ...options, mode: 'dry-run', env: {} }, io)
  // Then
  assert.equal(result.status, 'local-validation-only')
  assert.deepEqual(calls, [])
})
for (const [key, value] of [
  ['GITHUB_ACTIONS', 'false'],
  ['GITHUB_EVENT_NAME', 'pull_request'],
  ['GITHUB_REF', 'refs/heads/other'],
  ['GITHUB_REPOSITORY', 'fork/repo'],
  [
    'GITHUB_WORKFLOW_REF',
    'dev-five-git/devup-ui/.github/workflows/other.yml@refs/heads/main',
  ],
  ['ACTIONS_ID_TOKEN_REQUEST_URL', ''],
  ['ACTIONS_ID_TOKEN_REQUEST_TOKEN', ''],
])
  test(`denies real mode when ${key} is unauthorized`, () => {
    // Given
    const { options, io, calls } = fixture()
    // When / Then
    assert.throws(() =>
      publishSelected(
        { ...options, env: { ...options.env, [key]: value } },
        io,
      ),
    )
    assert.deepEqual(calls, [])
  })
for (const [name, result] of [
  ['missing', {}],
  ['wrong version', { version: '0.1.0' }],
  ['wrong integrity', { version: '0.1.1', dist: { integrity: 'foreign' } }],
])
  test(`denies root publication when a sibling registry result is ${name}`, () => {
    // Given
    const { options, io, calls } = fixture()
    // When / Then
    assert.throws(() =>
      publishSelected(options, {
        ...io,
        registry: (pack) => ({ name: pack.name, ...result }),
      }),
    )
    assert.deepEqual(calls, [])
  })
for (const [key, value] of [
  ['commit', 'older-action-sourceSha'],
  ['tree', 'different-tree'],
  ['files', { 'bun.lock': 'changed-lock' }],
])
  test(`denies publication when current source ${key} differs`, () => {
    // Given
    const { options, io, calls } = fixture()
    // When / Then
    assert.throws(() =>
      publishSelected(options, {
        ...io,
        source: () => ({ ...options.bundle.source, [key]: value }),
      }),
    )
    assert.deepEqual(calls, [])
  })
for (const [path, value] of [
  [['options', 'bundle', 'source', 'dirty'], true],
  [['options', 'bundle', 'packs', 'length'], 8],
  [['options', 'bundle', 'receipts', 0, 'run'], '123/2'],
  [['options', 'run'], '456/1'],
  [['io', 'inspect'], () => ({ integrity: 'corrupt' })],
  [['io', 'manifest'], () => ({ name: packageName(), version: '0.1.0' })],
  [['options', 'cwd'], join(root, 'packages/react')],
])
  test(`fails before external operations when ${path.join('.')} changes`, () => {
    // Given: mutate one independent boundary value in a fresh fixture.
    const f = fixture()
    const parent = path.slice(0, -1).reduce((object, key) => object[key], f)
    parent[path.at(-1)] = value
    // When / Then
    assert.throws(() => publishSelected(f.options, f.io))
    assert.deepEqual(f.calls, [])
  })
test('tolerates the untracked action executable when all recorded source bytes match', () => {
  // Given
  const { options, io, calls } = fixture(targets[0])
  const source = options.bundle.source
  // When
  publishSelected(options, {
    ...io,
    source: () => ({
      ...source,
      dirty: true,
      files: { ...source.files, 'changepacks.exe': 'tool' },
    }),
  })
  // Then
  assert.equal(calls[0][0], 'publish')
})
test('rejects unrelated untracked inputs when the action executable is present', () => {
  // Given
  const { options } = fixture()
  const source = options.bundle.source
  // When / Then
  assert.throws(() =>
    verifySource(source, {
      ...source,
      dirty: true,
      files: { ...source.files, changepacks: 'tool', 'evil.js': 'mutation' },
    }),
  )
})
test('propagates npm errors when the injected publication fails', () => {
  // Given
  const { options, io } = fixture(targets[0])
  const failure = new Error('injected registry outage')
  // When / Then
  assert.throws(
    () =>
      publishSelected(options, {
        ...io,
        publish: () => {
          throw failure
        },
      }),
    failure,
  )
})
test('reinspects a real local tarball when the publisher payload boundary is used', () => {
  // Given: genuine host proof, explicitly not a full-nine release positive.
  const directory = process.env.NATIVE_PROOF_BUNDLE
  const bundle = readJson(join(directory, 'bundle.json'))
  const pack = bundle.packs.find((item) => item.suffix)
  const row = targets.find((item) => item.suffix === pack.suffix)
  // When
  const actual = verifyTarball(join(directory, pack.file), {
    row,
    version: pack.version,
    image: pack.image,
  })
  // Then
  assert.deepEqual(actual, pack)
})
test('rejects the genuine proof when release run identity differs', () => {
  // Given
  const directory = process.env.NATIVE_PROOF_BUNDLE
  const bundle = readJson(join(directory, 'bundle.json'))
  // When / Then
  assert.throws(() =>
    verifyBundle(bundle, {
      directory,
      source: bundle.source,
      run: 'foreign/1',
    }),
  )
})

const e404 = () =>
  Object.assign(new Error('Command failed: npm view'), {
    stderr:
      'npm error code E404\nnpm error 404 No match found for version 1.1.1',
  })

test('asks the registry again while a just-published sibling still answers E404', () => {
  const waits = []
  let calls = 0
  const published = waitForRegistry(
    () => {
      calls += 1
      if (calls < 3) throw e404()
      return { version: '1.1.1' }
    },
    { sleep: (ms) => waits.push(ms) },
  )
  assert.deepEqual(published, { version: '1.1.1' })
  assert.equal(calls, 3)
  assert.deepEqual(waits, [10_000, 10_000])
})

test('fails once an E404 outlasts every attempt', () => {
  let calls = 0
  assert.throws(
    () =>
      waitForRegistry(
        () => {
          calls += 1
          throw e404()
        },
        { attempts: 4, delay: 1, sleep: () => {} },
      ),
    /npm view/,
  )
  assert.equal(calls, 4)
})

test('fails at once on a registry error other than E404', () => {
  let calls = 0
  const outage = Object.assign(new Error('Command failed: npm view'), {
    stderr: 'npm error code E503',
  })
  assert.throws(
    () =>
      waitForRegistry(
        () => {
          calls += 1
          throw outage
        },
        { sleep: () => assert.fail('must not wait') },
      ),
    (error) => error === outage,
  )
  assert.equal(calls, 1)
})

test('reads E404 from the message when the error carries no stderr', () => {
  let calls = 0
  const published = waitForRegistry(
    () => {
      calls += 1
      if (calls === 1) throw new Error('npm error code E404')
      return { version: '1.1.1' }
    },
    { sleep: () => {} },
  )
  assert.deepEqual(published, { version: '1.1.1' })
})

// A registry that serves each sibling once its second has come. Only the sleep
// between lookups moves the clock.
function slowRegistry(io, calls, servedAt) {
  const clock = { seconds: 0 }
  return {
    clock,
    io: {
      ...io,
      registry: (pack) => {
        if (clock.seconds < servedAt[pack.suffix]) throw e404()
        return io.registry(pack)
      },
      wait: {
        sleep: (ms) => {
          assert.deepEqual(
            calls.filter(([kind]) => kind === 'publish'),
            [],
            'must not wait after publishing',
          )
          clock.seconds += ms / 1000
        },
      },
    },
  }
}
const every = (seconds) =>
  Object.fromEntries(targets.map((row, index) => [row.suffix, seconds(index)]))

for (const [name, servedAt, waited] of [
  // Run 51356205797 attempt 1: seconds from the root's first lookup
  // (14:55:18.570Z) to each version's publish time on npm. It gave up at 176.
  [
    'the 1.1.4 release',
    {
      'darwin-arm64': 281.1,
      'darwin-x64': 50.7,
      'linux-arm64-gnu': 182.9,
      'linux-arm64-musl': 42.3,
      'linux-x64-gnu': 53,
      'linux-x64-musl': 95,
      'win32-arm64-msvc': 74.9,
      'win32-x64-msvc': 298.5,
    },
    300,
  ],
  ['siblings that are already served', every(() => 0), 0],
  ['the last lookup the budget allows', every(() => 890), 890],
])
  test(`publishes the root once npm serves all eight siblings: ${name}`, () => {
    // Given
    const { options, io, calls } = fixture()
    assert.deepEqual(
      Object.keys(servedAt).sort(),
      targets.map((row) => row.suffix).sort(),
    )
    const slow = slowRegistry(io, calls, servedAt)
    // When
    const result = publishSelected(options, slow.io)
    // Then: each sibling is verified once, then the root goes out once.
    assert.equal(result.status, 'published')
    assert.deepEqual(calls, [
      ...targets.map((row) => ['registry', packageName(row)]),
      ['publish', resolve(options.directory, 'binding.tgz')],
    ])
    assert.equal(slow.clock.seconds, waited)
  })
for (const [name, servedAt] of [
  ['the first sibling', every((index) => (index === 0 ? Infinity : 0))],
  ['the last sibling', every((index) => (index === 7 ? Infinity : 0))],
  // Each is within a budget of its own, but not within the shared one.
  ['siblings served 5 minutes apart', every((index) => (index + 1) * 300)],
])
  test(`gives up within one 15 minute budget without publishing: ${name}`, () => {
    // Given
    const { options, io, calls } = fixture()
    const slow = slowRegistry(io, calls, servedAt)
    // When / Then
    assert.throws(() => publishSelected(options, slow.io), /npm view/)
    assert.equal(slow.clock.seconds, 890)
    assert.ok(calls.every(([kind]) => kind === 'registry'))
  })
test('denies root publication at once when a sibling is served late with foreign bytes', () => {
  // Given
  const { options, io, calls } = fixture()
  const slow = slowRegistry(
    io,
    calls,
    every(() => 20),
  )
  // When / Then
  assert.throws(
    () =>
      publishSelected(options, {
        ...slow.io,
        registry: (pack) => ({
          ...slow.io.registry(pack),
          dist: { integrity: 'foreign' },
        }),
      }),
    /registry integrity mismatch/,
  )
  assert.equal(slow.clock.seconds, 20)
  assert.deepEqual(calls, [['registry', packageName(targets[0])]])
})

test('waits with Atomics by default', () => {
  const start = Date.now()
  let calls = 0
  waitForRegistry(
    () => {
      calls += 1
      if (calls === 1) throw e404()
      return {}
    },
    { delay: 20 },
  )
  assert.ok(Date.now() - start >= 15)
})
