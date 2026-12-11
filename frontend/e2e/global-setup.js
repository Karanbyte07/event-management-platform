import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const frontendRoot = process.cwd()
const backendRoot = resolve(frontendRoot, '..', 'backend')
const python =
  process.env.PYTHON ||
  resolve(
    backendRoot,
    '.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
  )

export default async function globalSetup() {
  if (!process.env.TEST_DATABASE_URL) {
    throw new Error('E2E suite requires an isolated TEST_DATABASE_URL.')
  }
  const migration = spawnSync(python, ['-m', 'alembic', 'upgrade', 'head'], {
    cwd: backendRoot,
    encoding: 'utf8',
    windowsHide: true,
    env: {
      ...process.env,
      DATABASE_URL: process.env.TEST_DATABASE_URL,
    },
  })
  if (migration.status !== 0) {
    throw new Error(
      `E2E database migration failed: ${migration.stderr || migration.stdout}`,
    )
  }
}
