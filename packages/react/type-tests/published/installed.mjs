// Type-checks a project that has the package installed and emits declarations.
// From inside the workspace a type the package does not export is still named,
// by its path; installed, a project can only name what the exports reach, and
// fails to emit the declaration of anything else it exports (TS2883)
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')
const project = join(here, 'installed')
const installed = join(project, 'node_modules/@devup-ui/react')
const tsc = join(root, '../../node_modules/@typescript/native/bin/tsc')

rmSync(project, { recursive: true, force: true })
mkdirSync(installed, { recursive: true })
cpSync(join(root, 'dist'), join(installed, 'dist'), { recursive: true })
cpSync(join(root, 'package.json'), join(installed, 'package.json'))
// Its own package, so an import of the package's name finds the installed copy
writeFileSync(
  join(project, 'package.json'),
  JSON.stringify({ name: 'installed', private: true, type: 'module' }),
)
for (const file of ['theme.d.ts', 'app.tsx', 'native.tsx', 'declarations.tsx'])
  cpSync(join(here, file), join(project, file))

function check(name, compilerOptions, files) {
  const config = join(project, `tsconfig.${name}.json`)
  writeFileSync(
    config,
    JSON.stringify({
      compilerOptions: {
        strict: true,
        target: 'ESNext',
        jsx: 'react-jsx',
        skipLibCheck: true,
        types: [],
        ...compilerOptions,
      },
      files,
    }),
  )
  const { status } = spawnSync(process.execPath, [tsc, '-p', config], {
    stdio: 'inherit',
  })
  if (status !== 0) process.exit(status ?? 1)
}

const emit = { declaration: true, emitDeclarationOnly: true }
const bundler = { module: 'ESNext', moduleResolution: 'Bundler' }
const node16 = { module: 'Node16', moduleResolution: 'Node16' }
const web = ['theme.d.ts', 'app.tsx', 'declarations.tsx']
check('bundler', { ...bundler, ...emit, outDir: 'out/bundler' }, web)
check('node16', { ...node16, ...emit, outDir: 'out/node16' }, web)
check('native', { ...bundler, ...emit, outDir: 'out/native' }, ['native.tsx'])
// The declarations it emitted name only what another project can import. Read
// as sources, since declaration files are what `skipLibCheck` skips
const emitted = ['app', 'declarations'].map((name) => {
  cpSync(
    join(project, `out/bundler/${name}.d.ts`),
    join(project, `${name}.emitted.ts`),
  )
  return `${name}.emitted.ts`
})
check('emitted', { ...bundler, noEmit: true }, ['theme.d.ts', ...emitted])
