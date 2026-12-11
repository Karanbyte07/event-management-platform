import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const backendRoot = resolve(frontendRoot, '..', 'backend')
const python =
  process.env.PYTHON ||
  resolve(
    backendRoot,
    '.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
  )
const databaseScript = resolve(backendRoot, 'tests', 'e2e_database.py')
const playwrightCli = resolve(
  frontendRoot,
  'node_modules',
  '@playwright',
  'test',
  'cli.js',
)

const provisioned = spawnSync(python, [databaseScript, 'provision'], {
  cwd: backendRoot,
  encoding: 'utf8',
  windowsHide: true,
})

if (provisioned.status !== 0) {
  process.stderr.write(provisioned.stderr || 'Could not provision isolated E2E database.\n')
  process.exit(provisioned.status ?? 1)
}

const testDatabaseUrl = provisioned.stdout.trim()
const databaseName = new URL(testDatabaseUrl).pathname.slice(1)
let exitCode

try {
  const result = spawnSync(process.execPath, [playwrightCli, 'test'], {
    cwd: frontendRoot,
    stdio: 'inherit',
    windowsHide: true,
    env: {
      ...process.env,
      TEST_DATABASE_URL: testDatabaseUrl,
    },
  })
  exitCode = result.status ?? 1
} finally {
  const cleanup = spawnSync(python, [databaseScript, 'cleanup', databaseName], {
    cwd: backendRoot,
    encoding: 'utf8',
    windowsHide: true,
  })
  if (cleanup.status === 0) {
    process.stdout.write(cleanup.stdout)
  } else {
    process.stderr.write(
      cleanup.stderr || 'Could not remove the isolated E2E database.\n',
    )
    exitCode = 1
  }
}

process.exit(exitCode ?? 1)
