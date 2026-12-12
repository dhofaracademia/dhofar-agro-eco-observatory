import { publicUrl } from './publicUrl';

type Release = { release_id: string; path: string; artifacts: string[]; sha256:Record<string,string> };
let release: Promise<Release | null> | undefined;

/** Pin one immutable release for this page session; never mix per-file fallbacks. */
export function getRelease(): Promise<Release | null> {
  if (!release) {
    release = fetch(publicUrl('data/latest_release.json'), { cache: 'no-store' }).then(async (r) => {
      // Older deployments have no manifest and may serve their SPA HTML for missing files.
      if (r.status === 404 || r.ok && r.headers.get('content-type')?.includes('text/html')) return null;
      if (!r.ok) throw new Error('Release manifest unavailable');
      const doc = await r.json() as Release;
      if (!/^[A-Za-z0-9_-]+$/.test(doc.release_id) || doc.path !== `releases/${doc.release_id}`) {
        throw new Error('Invalid release manifest');
      }
      if (!doc.artifacts?.length || !doc.artifacts.every(f=>/^[a-f0-9]{64}$/.test(doc.sha256?.[f] ?? ''))) throw Error('Incomplete manifest');
      return doc;
    }).catch((error: unknown) => {
      release = undefined; // A transient fetch error must remain retryable.
      throw error;
    });
  }
  return release;
}

export async function fetchReleaseData(path: string): Promise<Response> {
  if (!path.startsWith('data/') || path.includes('..')) throw new Error('Invalid data path');
  const current = await getRelease();
  const response = await fetch(publicUrl(current ? `data/${current.path}/${path.slice(5)}` : path));
  if(current && response.ok){
    const bytes=await response.clone().arrayBuffer();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(current.sha256[path.slice(5)]!==hash)throw Error('Release integrity mismatch');
  }
  return response;
}
