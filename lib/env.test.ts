import { describe, expect, it } from 'bun:test'

// Read the real module once per environment, independent of the host and module cache.
function loadBaseUrl(overrides: Record<string, string>) {
  return Bun.spawnSync(
    [
      process.execPath,
      '--no-env-file',
      '-e',
      'import { APP_BASE_URL } from "./env.ts"; console.log(APP_BASE_URL)',
    ],
    {
      cwd: import.meta.dir,
      env: { NODE_ENV: 'production', ...overrides },
      stdout: 'pipe',
      stderr: 'pipe',
    }
  )
}

describe('canonical base URL', () => {
  it('rejects production without a canonical host instead of publishing localhost links', () => {
    for (const env of [
      {},
      { VERCEL_ENV: 'production', VERCEL_URL: 'deployment.example' },
    ]) {
      const result = loadBaseUrl(env)
      expect(result.exitCode).toBe(1)
      expect(result.stderr.toString()).toContain('NEXT_PUBLIC_BASE_URL')
    }
  })

  it('uses the explicit URL before the production domain', () => {
    const result = loadBaseUrl({
      NEXT_PUBLIC_BASE_URL: 'https://www.site.example',
      VERCEL_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'site.example',
    })
    expect(result.exitCode).toBe(0)
    expect(result.stdout.toString().trim()).toBe('https://www.site.example')
  })

  it('keeps production and preview links on their respective hosts', () => {
    const hosts = {
      VERCEL_PROJECT_PRODUCTION_URL: 'site.example',
      VERCEL_BRANCH_URL: 'branch.example',
      VERCEL_URL: 'deployment.example',
    }
    const production = loadBaseUrl({ ...hosts, VERCEL_ENV: 'production' })
    const preview = loadBaseUrl({ ...hosts, VERCEL_ENV: 'preview' })
    const deployment = loadBaseUrl({
      VERCEL_ENV: 'preview',
      VERCEL_URL: hosts.VERCEL_URL,
    })
    expect(production.stdout.toString().trim()).toBe('https://site.example')
    expect(preview.stdout.toString().trim()).toBe('https://branch.example')
    expect(deployment.stdout.toString().trim()).toBe(
      'https://deployment.example'
    )
  })

  it('allows localhost in development', () => {
    const result = loadBaseUrl({ NODE_ENV: 'development' })
    expect(result.exitCode).toBe(0)
    expect(result.stdout.toString().trim()).toBe('https://localhost:3000')
  })
})
