// Runs the changepacks `publishDryRun.node` command of every npm package
// changepacks publishes with it, with `npm` replaced by a stub that checks the
// tarball the command hands to `npm publish`: that it exists and packs the
// package it was run in. A release runs the same command from the same
// directory, so a pack destination that `npm publish` does not read fails
// here instead of at release time.
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'

/** The `package/package.json` entry of a gzipped npm tarball */
function readPackedManifest(file) {
  const tar = gunzipSync(readFileSync(file))
  for (let at = 0; at + 512 <= tar.length; ) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/s, '')
    if (!name) break
    const size = parseInt(tar.toString('utf8', at + 124, at + 136).trim() || '0', 8)
    if (name === 'package/package.json')
      return tar.toString('utf8', at + 512, at + 512 + size)
    at += 512 + Math.ceil(size / 512) * 512
  }
  throw new Error(`${file} holds no package/package.json`)
}

const root = resolve(import.meta.dirname, '../..')
const config = JSON.parse(
  readFileSync(join(root, '.changepacks/config.json'), 'utf8'),
)
const command = config.publishDryRun?.node
if (typeof command !== 'string') throw new Error('no publishDryRun.node command')

const manifests = [
  ...readdirSync(join(root, 'packages')).map((name) => `packages/${name}/package.json`),
  ...readdirSync(join(root, 'bindings')).map((name) => `bindings/${name}/package.json`),
].filter(
  (path) =>
    existsSync(join(root, path)) &&
    !(path in (config.publishDryRun ?? {})) &&
    !JSON.parse(readFileSync(join(root, path), 'utf8')).private,
)

const stub = mkdtempSync(join(tmpdir(), 'npm-stub-'))
const record = join(stub, 'calls')
// `pwd -W` gives the Windows path under Git Bash; elsewhere it fails and `pwd` answers
writeFileSync(
  join(stub, 'npm'),
  `#!/bin/sh\nprintf '%s\\t%s\\n' "$(pwd -W 2>/dev/null || pwd)" "$*" >> '${record}'\n`,
)
chmodSync(join(stub, 'npm'), 0o755)

const failures = []
try {
  for (const manifest of manifests) {
    const dir = join(root, manifest, '..')
    const { name, version } = JSON.parse(readFileSync(join(root, manifest), 'utf8'))
    rmSync(record, { force: true })
    try {
      execFileSync('sh', ['-c', command], {
        cwd: dir,
        stdio: ['ignore', 'ignore', 'inherit'],
        env: { ...process.env, PATH: `${stub}:${process.env.PATH}` },
      })
      const [cwd, args] = readFileSync(record, 'utf8').trim().split('\t')
      const tarball = args.split(' ').find((arg) => arg.endsWith('.tgz'))
      if (!tarball) throw new Error(`npm was called without a tarball: ${args}`)
      const file = resolve(cwd, tarball)
      if (!existsSync(file)) throw new Error(`npm publish reads ${file}, which the pack did not write`)
      const packed = JSON.parse(readPackedManifest(file))
      if (packed.name !== name || packed.version !== version)
        throw new Error(`npm publish reads ${packed.name}@${packed.version} instead of ${name}@${version}`)
      rmSync(file)
      console.log(`ok ${manifest}`)
    } catch (error) {
      failures.push(`${manifest}: ${error.message}`)
    }
  }
} finally {
  rmSync(stub, { recursive: true, force: true })
}
if (failures.length > 0) {
  console.error(failures.join('\n'))
  process.exit(1)
}
