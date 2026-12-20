import { useEffect, useMemo, useRef, useState } from "react";
import FamilyTree from "@shared/components/FamilyTree";
import type { TaxonNode, ColorTheme } from "@shared/types";
import { PORTAL_THEME, buildClassPaletteFromTree } from "../colors";

// Curated subsets: a hand-curated, sourced list of taxa (a reserve, one tree),
// drawn as the tree pruned to just those taxa and their ancestors, across
// kingdoms. Built by portal/scripts/buildSubsets.ts from curated/subsets/;
// see docs/curated-subsets.md. Everything shown here is either a node that
// already exists in the tree or text quoted from a cited source.

interface PathStep { rank: string; id: string; name: string }
interface SubsetSource { id: string; url?: string; doi?: string; citation: string }
interface SubsetMember {
  name: string;
  relation: string;
  source: string;
  locator?: string;
  locality?: string;
  note?: string;
  kingdom: string;
  familySlug: string;
  nodeId: string;
  rank: string;
  commonName: string | null;
  path: PathStep[];
}
interface Subset {
  slug: string;
  title: string;
  parent?: string;
  children?: string[];
  place?: { name: string; lat?: number; lon?: number };
  description: { quote: string; source: string }[];
  sources: SubsetSource[];
  members: SubsetMember[];
  unresolved?: { label: string; count: number | null; status: string; source: string; locator?: string }[];
}
interface SubsetIndexEntry { slug: string; title: string; parent: string | null; memberCount: number }

const RELATION_LABELS: Record<string, string> = {
  "focal-tree": "the tree itself",
  host: "host tree",
  "type-locality": "type locality",
  "described-from": "described from here",
  recorded: "recorded",
};

const base = import.meta.env.BASE_URL ?? "/";

function sourceHref(s: SubsetSource | undefined): string | undefined {
  if (!s) return undefined;
  return s.doi ? `https://doi.org/${s.doi}` : s.url;
}

function subsetHref(slug: string | null): string {
  const p = new URLSearchParams(window.location.search);
  if (slug) p.set("subset", slug); else p.delete("subset");
  const qs = p.toString();
  return qs ? `?${qs}` : window.location.pathname;
}

/** Merge the members' kingdom-to-node paths into one tree under a subset root. */
function buildTree(subset: Subset): TaxonNode {
  const root: TaxonNode = { id: `SUBSET_${subset.slug}`, name: subset.title, rank: "SUBSET", children: [] };
  const byId = new Map<string, TaxonNode>([[root.id, root]]);
  for (const m of subset.members) {
    let parent = root;
    m.path.forEach((step, i) => {
      let node = byId.get(step.id);
      if (!node) {
        const isLeaf = i === m.path.length - 1;
        node = {
          id: step.id,
          name: step.name,
          rank: step.rank,
          children: [],
          ...(step.rank === "FAMILY" ? { familySlug: m.familySlug } : {}),
          ...(isLeaf && m.commonName ? { commonName: m.commonName } : {}),
        };
        byId.set(step.id, node);
        (parent.children ??= []).push(node);
      }
      parent = node;
    });
  }
  const prune = (n: TaxonNode) => {
    if (n.children && n.children.length === 0) delete n.children;
    n.children?.forEach(prune);
  };
  prune(root);
  return root;
}

export default function SubsetView({ slug, kingdom }: { slug: string; kingdom: string }) {
  const [subset, setSubset] = useState<Subset | null>(null);
  const [index, setIndex] = useState<SubsetIndexEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pendingZoomId = useRef<string | null>(null);
  const memberRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // The slug only changes with a full page load (subset links are plain hrefs),
  // so there is no stale state to reset here.
  useEffect(() => {
    fetch(`${base}data/subsets/${encodeURIComponent(slug)}.json`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`no subset "${slug}"`))))
      .then(setSubset)
      .catch(e => setError(String(e.message ?? e)));
    fetch(`${base}data/subsets/index.json`)
      .then(r => (r.ok ? r.json() : []))
      .then(setIndex)
      .catch(() => setIndex([]));
  }, [slug]);

  const tree = useMemo(() => (subset ? buildTree(subset) : null), [subset]);
  const colorTheme = useMemo<ColorTheme>(
    () => ({ ...PORTAL_THEME, classPalette: tree ? buildClassPaletteFromTree(tree) : undefined }),
    [tree],
  );
  const sources = useMemo(() => new Map((subset?.sources ?? []).map(s => [s.id, s])), [subset]);
  const titleOf = (s: string) => index.find(e => e.slug === s)?.title ?? s;

  useEffect(() => {
    if (selectedId) memberRefs.current.get(selectedId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  const shell = (body: React.ReactNode) => (
    <div style={{
      display: "flex", flexDirection: "column", height: "100vh", background: "#0f1117", color: "#e0e0e0",
      fontFamily: "'SF Pro Text', 'Helvetica Neue', system-ui, sans-serif",
    }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "12px 20px", borderBottom: "1px solid #1e2030" }}>
        <span style={{ fontSize: 18, fontWeight: 600 }}>Systema Naturae</span>
        <span style={{ fontSize: 13, color: "#777" }}>Curated subset</span>
        <a href={subsetHref(null)} style={{ marginLeft: "auto", fontSize: 13, color: "#8899cc" }}>← Full tree</a>
      </div>
      {body}
    </div>
  );

  if (error) return shell(<div style={{ padding: 24, color: "#c88" }} data-testid="subset-error">Could not load subset: {error}</div>);
  if (!subset || !tree) return shell(<div style={{ padding: 24, color: "#777" }}>Loading…</div>);

  const kingdoms = [...new Set(subset.members.map(m => m.kingdom))];

  return shell(
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <div style={{ flex: 1, overflow: "hidden", position: "relative" }} data-testid="subset-tree">
        <FamilyTree
          data={tree}
          layout="radial"
          onSelect={n => setSelectedId(n?.id ?? null)}
          selectedId={selectedId}
          pendingZoomId={pendingZoomId}
          colorTheme={colorTheme}
          collapseThreshold={99999}
        />
      </div>
      <aside style={{ width: 400, overflowY: "auto", borderLeft: "1px solid #1e2030", padding: "16px 20px", fontSize: 13, lineHeight: 1.5 }}>
        <h1 style={{ fontSize: 20, margin: "0 0 4px" }} data-testid="subset-title">{subset.title}</h1>
        {subset.place && <div style={{ color: "#888" }}>{subset.place.name}</div>}
        {subset.parent && (
          <div style={{ marginTop: 6 }}>Part of <a href={subsetHref(subset.parent)} style={{ color: "#8899cc" }}>{titleOf(subset.parent)}</a></div>
        )}
        {(subset.children ?? []).length > 0 && (
          <div style={{ marginTop: 6 }}>
            Within it:{" "}
            {subset.children!.map((c, i) => (
              <span key={c}>{i > 0 && ", "}<a href={subsetHref(c)} style={{ color: "#8899cc" }}>{titleOf(c)}</a></span>
            ))}
          </div>
        )}

        {subset.description.map((d, i) => (
          <blockquote key={i} style={{ margin: "12px 0", padding: "4px 10px", borderLeft: "3px solid #3a3d50", color: "#ccc" }}>
            “{d.quote}”{" "}
            <a href={sourceHref(sources.get(d.source))} target="_blank" rel="noreferrer" style={{ color: "#777", fontSize: 11 }}>
              [{sources.get(d.source)?.citation ?? d.source}]
            </a>
          </blockquote>
        ))}

        <h2 style={{ fontSize: 14, margin: "16px 0 6px", color: "#aaa" }}>
          {subset.members.length} taxa across {kingdoms.length} {kingdoms.length === 1 ? "kingdom" : "kingdoms"}
        </h2>
        {subset.members.map(m => {
          const src = sources.get(m.source);
          const selected = selectedId === m.nodeId;
          return (
            <div
              key={m.nodeId}
              ref={el => { if (el) memberRefs.current.set(m.nodeId, el); }}
              data-testid="subset-member"
              onClick={() => { setSelectedId(m.nodeId); pendingZoomId.current = m.nodeId; }}
              style={{
                padding: "8px 10px", margin: "0 0 6px", borderRadius: 6, cursor: "pointer",
                background: selected ? "#1e2030" : "#141420", border: `1px solid ${selected ? "#3a3d50" : "#1e2030"}`,
              }}
            >
              <div>
                <i>{m.name}</i>
                {m.commonName && <span style={{ color: "#888" }}> · {m.commonName}</span>}
                <span style={{ float: "right", fontSize: 11, color: "#9a8" }}>{RELATION_LABELS[m.relation] ?? m.relation}</span>
              </div>
              {m.locality && <div style={{ color: "#888", fontSize: 12 }}>{m.locality}</div>}
              {m.locator && <div style={{ color: "#aaa", fontSize: 12 }}>{m.locator}</div>}
              {m.note && <div style={{ color: "#777", fontSize: 11 }}>{m.note}</div>}
              <div style={{ fontSize: 11, marginTop: 2 }}>
                <a href={sourceHref(src)} target="_blank" rel="noreferrer" style={{ color: "#777" }}>{src?.citation ?? m.source}</a>
                {" · "}
                <a href={`${base}${m.kingdom}.html?family=${encodeURIComponent(m.familySlug)}&node=${encodeURIComponent(m.nodeId)}`}
                   style={{ color: "#8899cc" }}>
                  Open in {m.kingdom === kingdom ? "tree" : `${m.kingdom} tree`}
                </a>
              </div>
            </div>
          );
        })}

        {(subset.unresolved ?? []).length > 0 && (
          <>
            <h2 style={{ fontSize: 14, margin: "16px 0 6px", color: "#aaa" }}>Not (yet) in the tree</h2>
            {subset.unresolved!.map((u, i) => (
              <div key={i} style={{ padding: "6px 10px", marginBottom: 6, borderRadius: 6, border: "1px dashed #2a2d40", color: "#aaa" }}>
                {u.label}{u.count != null && ` (${u.count.toLocaleString()})`}
                <div style={{ fontSize: 11, color: "#777" }}>
                  {u.status} ·{" "}
                  <a href={sourceHref(sources.get(u.source))} target="_blank" rel="noreferrer" style={{ color: "#777" }}>
                    {sources.get(u.source)?.citation ?? u.source}
                  </a>
                  {u.locator && ` (${u.locator})`}
                </div>
              </div>
            ))}
          </>
        )}

        <h2 style={{ fontSize: 14, margin: "16px 0 6px", color: "#aaa" }}>Sources</h2>
        <ol style={{ paddingLeft: 18, margin: 0, color: "#999", fontSize: 12 }}>
          {subset.sources.map(s => (
            <li key={s.id}><a href={sourceHref(s)} target="_blank" rel="noreferrer" style={{ color: "#999" }}>{s.citation}</a></li>
          ))}
        </ol>
      </aside>
    </div>,
  );
}
