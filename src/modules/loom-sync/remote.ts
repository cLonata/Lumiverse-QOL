import { parseArtifact, record } from './artifact'
import { resolveSource } from './sources'
import type { SyncAPI } from './types'

const MAX_BYTES = 4 * 1024 * 1024

async function fetchJson(api: SyncAPI, url: string, label: string, timeoutMs: number): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    // The host proxy bounds its own requests. This deadline only wraps reads;
    // never abandon a pending write and release its concurrency lock.
    const response = await Promise.race([
      api.cors(url, { method: 'GET', headers: { Accept: 'application/json', 'Cache-Control': 'no-cache, no-store' } }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${label}: download timed out.`)), timeoutMs) }),
    ])
    if (!record(response) || !Number.isInteger(response.status) || typeof response.body !== 'string') throw new Error(`${label}: invalid proxy response.`)
    if (response.status === 404 || (response.status === 422 && label.startsWith('Branch '))) throw new Error(`${label} is not published on GitHub.`)
    if (response.status !== 200) throw new Error(`${label}: HTTP ${response.status}.`)
    if (response.body.length > MAX_BYTES || new TextEncoder().encode(response.body).length > MAX_BYTES) throw new Error(`${label}: artifact exceeds 4 MiB.`)
    try { return JSON.parse(response.body) } catch { throw new Error(`${label}: invalid JSON.`) }
  } finally { clearTimeout(timer) }
}

export async function retrieveArtifact(api: SyncAPI, sourceId: unknown, branchName: unknown, timeoutMs = 30_000) {
  const { source, branch } = resolveSource(sourceId, branchName)
  const head = await fetchJson(api, `https://api.github.com/repos/${source.repository}/commits/${branch}?qol=${Date.now()}`, `Branch ${branch}`, timeoutMs)
  if (!record(head) || typeof head.sha !== 'string' || !/^[a-f0-9]{40}$/.test(head.sha)) throw new Error('GitHub returned an invalid commit.')
  const artifact = await fetchJson(api, `https://raw.githubusercontent.com/${source.repository}/${head.sha}/${source.artifactPath}?qol=${Date.now()}`, `Fleuriste Loom artifact (${branch})`, timeoutMs)
  return { artifact: parseArtifact(artifact), commit: head.sha, branch }
}
