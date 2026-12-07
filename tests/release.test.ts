import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

test('manifest, package and lockfile versions and identifier remain consistent', () => {
  const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
  const manifest = read('spindle.json'), pkg = read('package.json'), lock = read('package-lock.json')
  expect([manifest.version, pkg.version, lock.version, lock.packages[''].version]).toEqual(Array(4).fill('0.3.0'))
  expect(manifest.identifier).toBe('lumiverse_qol')
  expect(manifest.permissions).toEqual(['app_manipulation', 'presets', 'cors_proxy'])
  expect(manifest.entry_frontend).toBe('dist/frontend.js')
  expect(manifest.entry_backend).toBe('dist/backend.js')
})
