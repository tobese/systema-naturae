/**
 * Build curated subsets: curated/subsets/<slug>.json -> portal/public/data/subsets/<slug>.json
 *
 * A subset is a hand-curated, sourced list of taxa (a reserve, one tree, a
 * radio interview's species). It adds no taxonomy. Every member must resolve
 * to a node that already exists in the tree, and must cite one of the subset's
 * sources. See docs/curated-subsets.md.
 *
 * Resolution is exact and loud. The member names its family; the family is
 * located through the kingdom skeletons (portal/data/kingdom-config.json inputs)
 * and lib/familyPath.ts, and the member's name must match exactly one node in
 * that family file. A miss or an ambiguous match fails the build. That is the
 * point: a subset that silently dropped a member, or picked the wrong homonym,
 * would be a confident wrong statement about a place.
 *
 * Output per member: kingdom, familySlug, nodeId and the rank path from kingdom
 * to the node (ids and names from the tree, never invented), so the portal can
 * draw the pruned cross-kingdom tree without loading six kingdoms.
 *
 * Env: SN_TAXONOMY_ROOT  repo root holding taxonomy/ (default: this checkout).
 *      Lets a sparse worktree without taxonomy/ build against the live tree.
 *
 * Run: sh scripts/buildSubsets.sh   (or npx tsx scripts/buildSubsets.ts)
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, rmSync } from "fs";
import { resolve, join } from "path";
import { resolveFamilyFile } from "./lib/familyPath.js";

const REPO = resolve(import.meta.dirname, "..", "..");
const TAXONOMY_ROOT = process.env.SN_TAXONOMY_ROOT ? resolve(process.env.SN_TAXONOMY_ROOT) : REPO;
const SUBSET_DIR = join(REPO, "curated", "subsets");
const OUT_DIR = join(REPO, "portal", "public", "data", "subsets");
const PORTAL_KINGDOMS = ["animalia", "plantae", "fungi", "chromista", "protozoa", "archaea"];

interface Node {
  id: string;
  name: string;
  rank: string;
  appSlug?: string;
  commonName?: string;
  authorship?: string;
  children?: Node[];
  speciesList?: Node[];
}
interface PathStep { rank: string; id: string; name: string }
interface SubsetSource { id: string; url?: string; doi?: string; citation: string }
interface SubsetMember {
  name: string; family: string; relation: string; source: string;
  locator?: string; locality?: string; note?: string;
  /** Pin one node when the family holds several with this name. */
  nodeId?: string;
}
interface Subset {
  slug: string; title: string; parent?: string; children?: string[];
  place?: { name: string; lat?: number; lon?: number; coordinateSource?: string };
  description: { quote: string; source: string }[];
  sources: SubsetSource[];
  members: SubsetMember[];
  unresolved?: { label: string; count: number | null; status: string; source: string; locator?: string }[];
}

const RELATIONS = new Set(["focal-tree", "host", "type-locality", "described-from", "recorded"]);

/** FAMILY name -> {kingdom, path to the family} across the portal kingdoms. */
function indexFamilies(): Map<string, { kingdom: string; path: PathStep[]; slug: string }[]> {
  const config = JSON.parse(readFileSync(join(REPO, "portal", "data", "kingdom-config.json"), "utf-8")) as {
    kingdoms: Record<string, { input: string }>;
  };
  const index = new Map<string, { kingdom: string; path: PathStep[]; slug: string }[]>();
  for (const kingdom of PORTAL_KINGDOMS) {
    const input = config.kingdoms[kingdom]?.input;
    if (!input) continue;
    const root = JSON.parse(readFileSync(join(REPO, "portal", input), "utf-8")) as Node;
    const walk = (node: Node, path: PathStep[]) => {
      const here = [...path, { rank: node.rank, id: node.id, name: node.name }];
      if (node.rank === "FAMILY" && node.appSlug) {
        const list = index.get(node.name) ?? [];
        list.push({ kingdom, path: here, slug: node.appSlug });
        index.set(node.name, list);
        return;
      }
      for (const c of node.children ?? []) walk(c, here);
    };
    walk(root, []);
  }
  return index;
}

/** Match a bare binomial, allowing for the authority some nodes carry inside `name`. */
function nameMatches(node: Node, wanted: string): boolean {
  if (node.name === wanted) return true;
  if (!node.name.startsWith(wanted + " ")) return false;
  // "Smilax zeylanica L." matches "Smilax zeylanica"; "Puma concolor coryi" must not.
  // An authority starts with an upper-case letter or "(" - an epithet never does.
  const rest = node.name.slice(wanted.length + 1);
  return rest === node.authorship || /^[A-Z(]/.test(rest);
}

function findInFamily(family: Node, wanted: string): { node: Node; path: PathStep[] }[] {
  const hits: { node: Node; path: PathStep[] }[] = [];
  const walk = (node: Node, path: PathStep[]) => {
    const here = [...path, { rank: node.rank, id: node.id, name: node.name }];
    if (node.rank !== "FAMILY" && nameMatches(node, wanted)) hits.push({ node, path: here.slice(1) });
    for (const c of node.children ?? []) walk(c, here);
    for (const s of node.speciesList ?? []) walk(s, here);
  };
  walk(family, []);
  return hits;
}

function main() {
  if (!existsSync(SUBSET_DIR)) {
    console.log("no curated/subsets directory; nothing to build");
    return;
  }
  const families = indexFamilies();
  const familyCache = new Map<string, Node>();
  const errors: string[] = [];
  const built: Record<string, unknown>[] = [];
  const files = readdirSync(SUBSET_DIR).filter(f => f.endsWith(".json")).sort();
  const slugs = new Set(files.map(f => f.replace(/\.json$/, "")));

  for (const file of files) {
    const subset = JSON.parse(readFileSync(join(SUBSET_DIR, file), "utf-8")) as Subset;
    const where = `curated/subsets/${file}`;
    if (`${subset.slug}.json` !== file) errors.push(`${where}: slug "${subset.slug}" does not match the file name`);
    const sourceIds = new Set(subset.sources.map(s => s.id));
    for (const s of subset.sources) {
      if (!s.url && !s.doi) errors.push(`${where}: source "${s.id}" has neither url nor doi`);
    }
    for (const d of subset.description) {
      if (!sourceIds.has(d.source)) errors.push(`${where}: description quote cites unknown source "${d.source}"`);
    }
    if (subset.parent && !slugs.has(subset.parent)) errors.push(`${where}: parent "${subset.parent}" does not exist`);
    for (const c of subset.children ?? []) if (!slugs.has(c)) errors.push(`${where}: child "${c}" does not exist`);
    for (const u of subset.unresolved ?? []) {
      if (!sourceIds.has(u.source)) errors.push(`${where}: unresolved "${u.label}" cites unknown source "${u.source}"`);
    }

    const members = [];
    for (const m of subset.members) {
      const label = `${where}: ${m.name}`;
      if (!sourceIds.has(m.source)) errors.push(`${label}: cites unknown source "${m.source}"`);
      if (!RELATIONS.has(m.relation)) errors.push(`${label}: unknown relation "${m.relation}"`);
      const candidates = families.get(m.family) ?? [];
      if (candidates.length !== 1) {
        errors.push(`${label}: family "${m.family}" matches ${candidates.length} families in the portal kingdoms`);
        continue;
      }
      const fam = candidates[0];
      const rankName = (rank: string) => fam.path.find(p => p.rank === rank)?.name;
      const loc = {
        kingdom: fam.kingdom,
        phylum: rankName("PHYLUM"),
        cls: rankName("CLASS"),
        ord: rankName("ORDER"),
        slug: fam.slug,
      };
      const resolved = resolveFamilyFile(TAXONOMY_ROOT, loc);
      if (!existsSync(resolved.file)) {
        errors.push(`${label}: family file not found (${resolved.file}); set SN_TAXONOMY_ROOT?`);
        continue;
      }
      let familyTree = familyCache.get(resolved.file);
      if (!familyTree) {
        familyTree = JSON.parse(readFileSync(resolved.file, "utf-8")) as Node;
        familyCache.set(resolved.file, familyTree);
      }
      let hits = findInFamily(familyTree, m.name);
      if (m.nodeId) {
        // A pinned id settles a homonym or duplicate the curator has looked at;
        // it must still be one of the nodes carrying this name.
        hits = hits.filter(h => h.node.id === m.nodeId);
        if (hits.length !== 1) {
          errors.push(`${label}: pinned nodeId "${m.nodeId}" is not a node named "${m.name}" in ${fam.slug}`);
          continue;
        }
      } else if (hits.length !== 1) {
        const ids = hits.map(h => h.node.id).join(", ");
        errors.push(`${label}: ${hits.length} nodes named "${m.name}" in ${fam.slug}${ids ? ` (${ids}); pin one with "nodeId"` : ""}`);
        continue;
      }
      const { node, path } = hits[0];
      members.push({
        ...m,
        kingdom: fam.kingdom,
        familySlug: fam.slug,
        nodeId: node.id,
        rank: node.rank,
        commonName: node.commonName ?? null,
        authorship: node.authorship ?? null,
        path: [...fam.path, ...path],
      });
    }
    built.push({ ...subset, members, builtAt: new Date().toISOString() });
  }

  if (errors.length) {
    console.error(`buildSubsets: ${errors.length} problem(s), nothing written:`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  for (const s of built) writeFileSync(join(OUT_DIR, `${s.slug}.json`), JSON.stringify(s, null, 1));
  writeFileSync(join(OUT_DIR, "index.json"), JSON.stringify(
    built.map(s => ({ slug: s.slug, title: s.title, parent: s.parent ?? null, memberCount: (s.members as unknown[]).length })),
    null, 1,
  ));
  console.log(`buildSubsets: ${built.length} subset(s), ${built.reduce((n, s) => n + (s.members as unknown[]).length, 0)} member(s) -> portal/public/data/subsets/`);
}

main();
