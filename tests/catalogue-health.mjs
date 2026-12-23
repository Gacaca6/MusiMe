/* Live check of the music catalogue the app searches. Run: node tests/catalogue-health.mjs
   Fails when the FIRST mirror in app.js stops returning the full catalogue, i.e. when
   songs would start going missing for users. The floors are far below the counts seen
   on 2026-12-23 (Omah Lay 236, Burna Boy 669) but far above a region-limited mirror (1-3). */
import { readFile } from 'node:fs/promises';
const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const mirrors = [...app.match(/const SAAVN_MIRRORS = \[([\s\S]*?)\];/)[1].matchAll(/"(https:[^"]+)"/g)].map((m) => m[1]);
async function get(url) {
  let error;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 5000 * attempt));
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()).data;
    } catch (e) { error = e; }
  }
  throw new Error(`${url}: ${error.message}`);
}
const problems = [];
async function check(name, run) {
  try { console.log(`ok   ${name}: ${await run()}`); }
  catch (e) { problems.push(name); console.log(`FAIL ${name}: ${e.message}`); }
}
const main = mirrors[0];
const songSearch = (artist, floor) => check(`${artist} songs`, async () => {
  const data = await get(`${main}/search/songs?query=${encodeURIComponent(artist)}&limit=30&page=0`);
  if (!(data?.total >= floor) || !(data.results?.length >= 20)) throw new Error(`only ${data?.total} found, expected at least ${floor}`);
  if (!data.results.some((s) => s.downloadUrl?.some((d) => /^https?:/.test(d.url)))) throw new Error('no playable links');
  return data.total;
});
await Promise.all([
  songSearch('omah lay', 50), songSearch('burna boy', 100), songSearch('israel mbonyi', 50),
  check('artist search', async () => {
    const data = await get(`${main}/search/artists?query=omah%20lay&limit=12&page=0`);
    if (!data?.results?.some((a) => a.id === '5799899')) throw new Error('Omah Lay profile not found');
    return 'found';
  }),
  check('artist catalogue', async () => {
    const data = await get(`${main}/artists/5799899/songs?page=0&sortBy=popularity&sortOrder=desc`);
    if (!(data?.total >= 50) || !data.songs?.length) throw new Error(`only ${data?.total} songs`);
    return data.total;
  }),
  // Backups being down does not hide songs, so it only warns.
  ...mirrors.slice(1).map(async (m) => {
    try { await get(`${m}/songs/JDsJ-dSE`); console.log(`ok   backup ${m}`); }
    catch (e) { console.log(`::warning::Backup server is down: ${e.message}`); }
  }),
]);
if (problems.length) {
  console.log(`::error::The main music catalogue (${main}) is failing: ${problems.join(', ')}. Users will see missing songs until SAAVN_MIRRORS[0] in app.js is replaced.`);
  process.exitCode = 1;
}
