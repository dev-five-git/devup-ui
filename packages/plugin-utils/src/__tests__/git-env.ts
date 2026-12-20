/**
 * The variables git sets for the hooks it runs (`git rev-parse
 * --local-env-vars` lists them), which name the repository the hook belongs
 * to. A `git` started with them works on that repository whatever directory
 * it starts in.
 */
const REPOSITORY_VARIABLES = new Set([
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_CONFIG',
  'GIT_CONFIG_COUNT',
  'GIT_CONFIG_PARAMETERS',
  'GIT_DIR',
  'GIT_GRAFT_FILE',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_INTERNAL_SUPER_PREFIX',
  'GIT_NO_REPLACE_OBJECTS',
  'GIT_OBJECT_DIRECTORY',
  'GIT_PREFIX',
  'GIT_REPLACE_REF_BASE',
  'GIT_SHALLOW_FILE',
  'GIT_WORK_TREE',
])

/**
 * The environment for a `git` (or a script that runs `git`) a test starts in
 * a repository of its own: `env` without the variables that name another
 * repository, plus `extra`. Run from a git hook, as the pre-commit hook runs
 * the tests, such a `git` would otherwise work on the repository being
 * committed to: `git init` marks it bare and `git add` writes to its index.
 */
export function ownRepositoryEnv(
  extra: Record<string, string> = {},
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(
      Object.entries(env).filter(([name]) => !REPOSITORY_VARIABLES.has(name)),
    ),
    ...extra,
  }
}
