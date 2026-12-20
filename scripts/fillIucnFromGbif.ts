/**
 * Fill `iucnStatus` in shared/data/wiki-images.json from GBIF, for species Wikidata has no P141 for.
 *
 * fetchWikidataImages.ts is the main source and stays so. Some assessed species have no IUCN status on
 * Wikidata (two Endangered Atlantic Forest trees, Ormosia altimontana and Clusia studartiana, were how
 * this came up). GBIF serves the IUCN Red List category per species (/species/{key}/iucnRedListCategory),
 * so those get it from there, marked with where it came from:
 *
 *   iucnSource: "gbif:<speciesKey>"   iucnFetchedAt: ISO date
 *
 * Never overwrites a status Wikidata gave (an entry without iucnSource). Needs the entry to exist with a
 * qid (run fetchWikidataImages.ts --names first), because useWikiImages ignores entries without one.
 *
 * Usage:
 *   npx tsx scripts/fillIucnFromGbif.ts "Ormosia altimontana,Clusia studartiana"
 */
import { readFileSync, writeFileSync } from "fs";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_PATH = join(ROOT, "shared", "data", "wiki-images.json");
const GBIF = "https://api.gbif.org/v1";
const USER_AGENT = "systema-naturae/0.1 (https://github.com/tobese/systema-naturae)";
const CODES = new Set(["EX", "EW", "CR", "EN", "VU", "NT", "LC", "DD"]);

interface Entry { qid?: string; iucnStatus?: string; iucnSource?: string; iucnFetchedAt?: string; [k: string]: unknown }

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return (await res.json()) as T;
}

async function main() {
  const names = (process.argv[2] ?? "").split(",").map((n) => n.trim()).filter(Boolean);
  if (!names.length) throw new Error('usage: fillIucnFromGbif.ts "Genus species,..."');
  const cache = JSON.parse(readFileSync(CACHE_PATH, "utf-8")) as Record<string, Entry>;
  let changed = 0;
  for (const name of names) {
    const entry = cache[name];
    if (!entry?.qid) { console.log(`skip ${name}: no sidecar entry with a qid (run fetchWikidataImages --names first)`); continue; }
    if (entry.iucnStatus && !entry.iucnSource) { console.log(`keep ${name}: Wikidata gives ${entry.iucnStatus}`); continue; }
    const match = await get<{ usageKey?: number; matchType?: string; rank?: string; canonicalName?: string }>(
      `${GBIF}/species/match?name=${encodeURIComponent(name)}&strict=true`);
    if (!match.usageKey || match.matchType !== "EXACT" || match.rank !== "SPECIES" || match.canonicalName !== name) {
      console.log(`skip ${name}: no exact GBIF species match (${match.matchType ?? "none"})`);
      continue;
    }
    const cat = await get<{ code?: string; category?: string }>(`${GBIF}/species/${match.usageKey}/iucnRedListCategory`);
    if (!cat.code || !CODES.has(cat.code)) { console.log(`skip ${name}: GBIF has no assessed category`); continue; }
    entry.iucnStatus = cat.code;
    entry.iucnSource = `gbif:${match.usageKey}`;
    entry.iucnFetchedAt = new Date().toISOString();
    changed++;
    console.log(`set  ${name}: ${cat.code} (gbif:${match.usageKey}, qid ${entry.qid})`);
  }
  if (changed) writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2) + "\n");
  console.log(`${changed} updated`);
}

main().catch((e) => { console.error(e); process.exit(1); });
