import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import FamilyTree from "@shared/components/FamilyTree";
import HabitatMap from "@shared/components/HabitatMap";
import NodeNav from "@shared/components/NodeNav";
import type { TaxonNode, ColorTheme } from "@shared/types";
import type { PortalNode } from "./types";
import { useUnifiedTree } from "./hooks/useUnifiedTree";
import { useUrlState } from "./hooks/useUrlState";
import { useTaxonomyLoader } from "./hooks/useTaxonomyLoader";
import UnifiedInfoPanel from "./components/UnifiedInfoPanel";
import SearchBox from "./components/SearchBox";
import InfoModal from "./components/InfoModal";
import CoverageModal from "./components/CoverageModal";
import SourcesModal from "./components/SourcesModal";
import EponymModal from "./components/EponymModal";
import InternationalDaysModal from "./components/InternationalDaysModal";
import TaxonomySidebar from "./components/TaxonomySidebar";
import OptionsPanel from "./components/OptionsPanel";
import type { PortalOptions } from "./components/OptionsPanel";
import { DEFAULT_MIN_DESCRIPTION_LENGTH } from "@shared/lib/description";
import { DescriptionGateProvider } from "./lib/descriptionContext";
import { useInternationalDays } from "./hooks/useInternationalDays";
import SpeciesOfTheDayModal from "./components/SpeciesOfTheDayModal";
import { useSpeciesOfTheDay } from "./hooks/useSpeciesOfTheDay";
import StatisticsHeader from "./components/StatisticsHeader";
import KingdomSwitcher from "./components/KingdomSwitcher";
import WheelOfNature from "./components/WheelOfNature";
import { BookReadingPane } from "./components/BookReadingPane";
import { ColorRegistryContext } from "./components/ColorRegistryContext.tsx";
import SubsetView from "./components/SubsetView";
function filterExtinct(node: TaxonNode | null): TaxonNode {
  if (!node) return { id: "", name: "", rank: "PHYLUM", children: [] } as unknown as TaxonNode;
  if (!node.children) return node;
  const filtered = node.children
    .filter(c => !c.extinct)
    .map(c => filterExtinct(c));
  return { ...node, children: filtered.length > 0 ? filtered : undefined };
}

function filterFossil(node: TaxonNode | null): TaxonNode {
  if (!node) return { id: "", name: "", rank: "PHYLUM", children: [] } as unknown as TaxonNode;
  if (!node.children) return node;
  const filtered = node.children
    .filter(c => !c.fossil)
    .map(c => filterFossil(c));
  return { ...node, children: filtered.length > 0 ? filtered : undefined };
}

function walkFind(node: TaxonNode, id: string): TaxonNode | null {
  if (node.id === id) return node;
  if (node.speciesList) {
    const foundSp = node.speciesList.find(s => s.id === id);
    if (foundSp) return foundSp;
  }
  for (const child of node.children ?? []) {
    const found = walkFind(child, id);
    if (found) return found;
  }
  return null;
}

function getPathToNode(root: TaxonNode, targetId: string): TaxonNode[] {
  function walk(node: TaxonNode, path: TaxonNode[]): TaxonNode[] | null {
    const next = [...path, node];
    if (node.id === targetId) return next;
    if (node.speciesList) {
      const foundSp = node.speciesList.find(s => s.id === targetId);
      if (foundSp) return [...next, foundSp];
    }
    for (const child of node.children ?? []) {
      const found = walk(child, next);
      if (found) return found;
    }
    return null;
  }
  return walk(root, []) ?? [];
}

function findNavContext(
  tree: TaxonNode,
  targetId: string,
): { parent: TaxonNode | null; siblings: TaxonNode[]; index: number } {
  if (tree.id === targetId) return { parent: null, siblings: [], index: 0 };
  function walk(node: TaxonNode): { parent: TaxonNode; siblings: TaxonNode[]; index: number } | null {
    const children = node.children ?? [];
    const idx = children.findIndex(c => c.id === targetId);
    if (idx !== -1) return { parent: node, siblings: children, index: idx };
    if (node.speciesList) {
      const spIdx = node.speciesList.findIndex(s => s.id === targetId);
      if (spIdx !== -1) {
        const allSiblings = [...children, ...node.speciesList];
        const combinedIdx = children.length + spIdx;
        return { parent: node, siblings: allSiblings, index: combinedIdx };
      }
    }
    for (const child of children) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  }
  return walk(tree) ?? { parent: null, siblings: [], index: 0 };
}

interface AppProps {
  kingdom?: string;
  colorRegistry: Record<string, ColorTheme>;
}

/** `?subset=<slug>` shows a curated subset (components/SubsetView.tsx) instead of the kingdom tree. */
export default function App(props: AppProps) {
  const subset = new URLSearchParams(window.location.search).get("subset");
  return subset ? <SubsetView slug={subset} kingdom={props.kingdom ?? "animalia"} /> : <KingdomApp {...props} />;
}

function KingdomApp({ kingdom = "animalia", colorRegistry }: AppProps) {
  const [layout, setLayout] = useState<"radial" | "vertical">("radial");
  const [options, setOptions] = useState<PortalOptions>({
    showExtinct: false,
    showFossil: false,
    collapseLarge: true,
    collapseThreshold: 30,
    nodeScale: 1.0,
    highlightWikipedia: false,
    highlightFossilExtinct: false,
    hideThinDescriptions: false,
    minDescriptionLength: DEFAULT_MIN_DESCRIPTION_LENGTH,
  });
  const [showInfo, setShowInfo] = useState(false);
  const [showCoverage, setShowCoverage] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const [showEponyms, setShowEponyms] = useState(false);
  const [showDays, setShowDays] = useState(false);
  const [showSotd, setShowSotd] = useState(false);
  const [showWheel, setShowWheel] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [viewMode, setViewMode] = useState<"graph" | "book">("graph");
  const [showRightSidebar, setShowRightSidebar] = useState(false);
  const [now, setNow] = useState(new Date());
  const { todaysDays } = useInternationalDays(kingdom);
  const [treeReady, setTreeReady] = useState(false);
const PROSE_RANKS = new Set(["GENUS", "SPECIES", "SUBSPECIES", "BREED", "BREED_GROUP", "HYBRID", "HYBRID_GROUP"]);

  const { taxonomyData, loading, manifest, loadOrder, loadProseFor, loadedOrders } = useTaxonomyLoader(kingdom);

  const speciesOfTheDay = useSpeciesOfTheDay(taxonomyData ?? undefined);
  const [expandedSubspeciesIds, setExpandedSubspeciesIds] = useState<Set<string>>(new Set());
  const [expandedBreedIds, setExpandedBreedIds] = useState<Set<string>>(new Set());
  const [highlightedContinent, setHighlightedContinent] = useState<string | null>(null);
  const [treeRotation, setTreeRotation] = useState(0);
  const [tooltipTargetId, setTooltipTargetId] = useState<string | null>(null);
  const pendingZoomId = useRef<string | null>(null);
  const sidebarScrollRef = useRef<HTMLDivElement>(null);

  const { focusedFamilySlug, focusedClassId, focusedOrderId, selectedNodeId, setFocus, setFocusedClass, setSelectedNodeId, navigateTo } = useUrlState();

  useEffect(() => {
    if (!sidebarScrollRef.current) return;
    sidebarScrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [selectedNodeId]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!tooltipTargetId) return;
    const t = setTimeout(() => setTooltipTargetId(null), 2000);
    return () => clearTimeout(t);
  }, [tooltipTargetId]);

  const showSplash = loading || !taxonomyData;

  // selected node is fully URL-driven so browser back/forward and deep-links work correctly
  const selected = useMemo(
    () => (selectedNodeId && taxonomyData ? walkFind(taxonomyData, selectedNodeId) : null),
    [selectedNodeId, taxonomyData],
  );

  const lastAutoZoomFamilyId = useRef<string | null>(null);

  // Auto-show right panel when a node is selected. Graph-only: the panel is a
  // graph affordance (HabitatMap / NodeNav / UnifiedInfoPanel) and in book mode
  // it would steal 380px from the reading column for no purpose - selecting a
  // species while reading should not pop a graph panel over the text.
  useEffect(() => {
    if (selected && viewMode === "graph") setShowRightSidebar(true);
  }, [selected, viewMode]);

  // Resolve focused family slug → node id
  const focusedFamilyId = useMemo(() => {
    if (!focusedFamilySlug || !taxonomyData) return null;
    function find(n: TaxonNode): string | null {
      if (n.rank === "FAMILY" && n.familySlug === focusedFamilySlug) return n.id;
      for (const c of n.children ?? []) { const r = find(c); if (r) return r; }
      return null;
    }
    return find(taxonomyData);
  }, [focusedFamilySlug, taxonomyData]);

  // When family focus changes, zoom to that family once.
  useEffect(() => {
    if (!focusedFamilyId) {
      lastAutoZoomFamilyId.current = null;
      return;
    }
    if (pendingZoomId.current) return;
    if (lastAutoZoomFamilyId.current === focusedFamilyId) return;
    pendingZoomId.current = focusedFamilyId;
    lastAutoZoomFamilyId.current = focusedFamilyId;
  }, [focusedFamilyId]);

  const { treeData, colorTheme, highlightedNodeIds, findNodeById, findNodeByName } = useUnifiedTree(
    taxonomyData,
    focusedFamilyId,
    focusedClassId,
    expandedSubspeciesIds,
    expandedBreedIds,
    highlightedContinent,
    options.highlightWikipedia,
    options.highlightFossilExtinct,
    loadedOrders,
    colorRegistry,
  );

  // Deep-link: resolve family slug or order ID to load the parent order on startup
  const deepLinkedOrders = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!manifest || loading) return;
    let orderId: string | null = null;
    if (focusedOrderId && manifest.orders[focusedOrderId]) {
      orderId = focusedOrderId;
    } else if (focusedFamilySlug) {
      orderId = manifest.familyToOrder[focusedFamilySlug] ?? null;
    }
    if (orderId && !deepLinkedOrders.current.has(orderId)) {
      deepLinkedOrders.current.add(orderId);
      loadOrder(orderId);
    }
  }, [focusedFamilySlug, focusedOrderId, manifest, loading, loadOrder]);

  // Filter tree based on options
  const filteredTreeData = useMemo(() => {
    let data = treeData;
    if (!options.showExtinct) data = filterExtinct(data);
    if (!options.showFossil) data = filterFossil(data);
    return data;
  }, [treeData, options.showExtinct, options.showFossil]);

  const handleSelect = useCallback((node: TaxonNode | null) => {
    if (!node) { setSelectedNodeId(null); return; }

    // KINGDOM/PHYLUM click → clear class focus, select this node (single atomic update)
    if (node.rank === "KINGDOM" || node.rank === "PHYLUM") {
      setFocusedClass(null, node.id);
      pendingZoomId.current = node.id;
      return;
    }

    // CLASS node click → focus / unfocus (compresses other classes to 35% of arc)
    if (node.rank === "CLASS") {
      if (node.id === focusedClassId) {
        setFocusedClass(null, null);
        pendingZoomId.current = node.id;
      } else {
        setFocusedClass(node.id, node.id);
        pendingZoomId.current = node.id;
      }
      return;
    }

    // FAMILY node click → focus / unfocus
    if (node.rank === "FAMILY") {
      const slug = node.familySlug ?? null;
      if (slug === focusedFamilySlug) {
        setFocus(null);
        setExpandedSubspeciesIds(new Set());
        setExpandedBreedIds(new Set());
        setHighlightedContinent(null);
      } else {
        navigateTo(slug, node.id);
        setExpandedSubspeciesIds(new Set());
        setExpandedBreedIds(new Set());
        setHighlightedContinent(null);
        pendingZoomId.current = node.id;
      }
      return;
    }

    // Node is outside the currently focused family → navigate to its context
    if (focusedFamilySlug && node.familySlug !== focusedFamilySlug) {
      setExpandedSubspeciesIds(new Set());
      setExpandedBreedIds(new Set());
      setHighlightedContinent(null);
      navigateTo(node.familySlug ?? null, node.id);
      if (node.familySlug) pendingZoomId.current = node.id;
      return;
    }

    // SPECIES with subspecies/breeds → toggle expansion
    if (node.rank === "SPECIES") {
      const fullNode = taxonomyData ? walkFind(taxonomyData, node.id) : null;
      const hasSubspecies = fullNode?.children?.some(c => c.rank === "SUBSPECIES") ?? false;
      const hasBreeds = fullNode?.children?.some(c => c.rank === "BREED_GROUP") ?? false;

      if (hasSubspecies) {
        setExpandedSubspeciesIds(prev => {
          const next = new Set(prev);
          if (next.has(node.id)) next.delete(node.id);
          else { next.add(node.id); pendingZoomId.current = node.id; }
          return next;
        });
      } else if (hasBreeds) {
        setExpandedBreedIds(prev => {
          const next = new Set(prev);
          if (next.has(node.id)) next.delete(node.id);
          else { next.add(node.id); pendingZoomId.current = node.id; }
          return next;
        });
      }
    }

    // ORDER click → lazy-load the order's full subtree
    if (node.rank === "ORDER" && node._dataFile && !loadedOrders.has(node.id)) {
      loadOrder(node.id);
    }

    // Species prose is not in the names tier, so the panel for anything under a
    // genus needs its genus's prose file before it can render a description.
    // Without this the graph looks as though it lost its descriptions.
    if (PROSE_RANKS.has(node.rank) && node.familySlug) {
      const orderId = manifest?.familyToOrder[node.familySlug];
      if (orderId) loadProseFor(orderId, node.id);
    }

    // Zoom to order-and-below so the tree pans to the destination (skip CLASS/PHYLUM — too jarring in overview)
    const ZOOM_RANKS = new Set(["ORDER", "SUBFAMILY", "TRIBE", "GENUS", "BREED_GROUP", "HYBRID_GROUP"]);
    if (ZOOM_RANKS.has(node.rank)) {
      pendingZoomId.current = node.id;
    }

    // Toggle selection: clicking same node deselects
    setSelectedNodeId(selectedNodeId === node.id ? null : node.id);
  }, [focusedFamilySlug, selectedNodeId, setFocus, setSelectedNodeId, navigateTo, taxonomyData]);

  const handleCollapseFamily = useCallback(() => {
    if (focusedFamilyId) pendingZoomId.current = focusedFamilyId;
    setFocus(null);
    setExpandedSubspeciesIds(new Set());
    setExpandedBreedIds(new Set());
    setHighlightedContinent(null);
  }, [setFocus, focusedFamilyId]);

  const handleCollapseClass = useCallback(() => {
    setFocusedClass(null, null);
  }, [setFocusedClass]);

  const selectedInTree = useMemo(
    () => selected ? (walkFind(treeData, selected.id) ?? selected) : null,
    [selected, treeData],
  );

  const navContext = useMemo(
    () => selected ? findNavContext(treeData, selected.id) : null,
    [selected, treeData],
  );

  const focusedFamilyNode = useMemo(
    () => focusedFamilyId && taxonomyData ? walkFind(taxonomyData, focusedFamilyId) : null,
    [focusedFamilyId, taxonomyData],
  );

  const focusedClassNode = useMemo(
    () => focusedClassId && taxonomyData ? walkFind(taxonomyData, focusedClassId) : null,
    [focusedClassId, taxonomyData],
  );

  const breadcrumbPath = useMemo(
    () => selected && taxonomyData ? getPathToNode(taxonomyData, selected.id) : [],
    [selected, taxonomyData],
  );

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "A") return;
      if (e.key === "Escape" && focusedFamilySlug) { handleCollapseFamily(); return; }
      if (e.key === "Escape" && focusedClassId) { handleCollapseClass(); return; }
      if (e.key === "c" || e.key === "C" || e.key === "Home") {
        if (selectedNodeId) {
          pendingZoomId.current = selectedNodeId;
          setTooltipTargetId(selectedNodeId);
          setTreeRotation(r => r); // force re-render
        }
        return;
      }
      if ((e.key === "q" || e.key === "Q") && layout === "radial") {
        e.preventDefault();
        setTreeRotation(r => r - 15);
        return;
      }
      if ((e.key === "e" || e.key === "E") && layout === "radial") {
        e.preventDefault();
        setTreeRotation(r => r + 15);
        return;
      }
      if (!selected || !navContext) return;
      const { parent, siblings, index } = navContext;
      let nextNode: TaxonNode | null = null;
      if (e.key === "ArrowLeft") {
        if (siblings.length > 1) nextNode = siblings[(index - 1 + siblings.length) % siblings.length];
      } else if (e.key === "ArrowRight") {
        if (siblings.length > 1) nextNode = siblings[(index + 1) % siblings.length];
      } else if (e.key === "ArrowUp" && parent) {
        e.preventDefault();
        nextNode = parent;
      }
      if (nextNode) {
        handleSelect(nextNode);
        setTooltipTargetId(nextNode.id);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selected, navContext, handleSelect, focusedFamilySlug, handleCollapseFamily, focusedClassId, handleCollapseClass, selectedNodeId, layout]);

  const totalSpecies = useMemo(() => {
    let n = 0;
    function walk(node: TaxonNode) {
      if (node.rank === "FAMILY") { n += (node as PortalNode).speciesCount ?? 0; return; }
      node.children?.forEach(walk);
    }
    if (!taxonomyData) return 0;
    walk(taxonomyData);
    return n;
  }, [taxonomyData]);

  const totalNodes = useMemo(() => {
    let n = 0;
    function walk(node: TaxonNode) { n++; node.children?.forEach(walk); }
    if (!taxonomyData) return 0;
    walk(taxonomyData);
    return n;
  }, [taxonomyData]);

  const formattedDatetime = now.toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

  const RANK_ORDER = ["KINGDOM", "PHYLUM", "CLASS", "ORDER", "FAMILY", "GENUS", "SPECIES"];

  const RANK_COLORS: Record<string, string> = {
    KINGDOM: "#c0a070", PHYLUM: "#9a8858", CLASS: "#7a9fc2",
    ORDER: "#6a8a7a", FAMILY: "#F5F5F5", GENUS: "#b5cd6a", SPECIES: "#e6a817",
  };

  const RANK_LABELS: Record<string, string> = {
    KINGDOM: "Kingdom", PHYLUM: "Phylum", CLASS: "Classes", ORDER: "Orders",
    FAMILY: "Families", GENUS: "Genera", SPECIES: "Species",
  };

  const btnBase: React.CSSProperties = {
    padding: "6px 14px",
    borderRadius: 6,
    border: "1px solid",
    fontSize: 13,
    cursor: "pointer",
  };

  const inFamilyFocus = focusedFamilySlug !== null;

  const contextSpecies = useMemo(() => {
    if (inFamilyFocus && focusedFamilyNode) {
      let n = 0;
      function walkFamily(node: TaxonNode) {
        if (node.rank === "SPECIES") { n++; return; }
        if (node.speciesList) { n += node.speciesList.length; }
        node.children?.forEach(walkFamily);
      }
      walkFamily(focusedFamilyNode);
      return n;
    }
    if (focusedClassId && focusedClassNode) {
      let n = 0;
      function walk(node: TaxonNode) {
        if (node.rank === "FAMILY") { n += (node as PortalNode).speciesCount ?? 0; return; }
        node.children?.forEach(walk);
      }
      walk(focusedClassNode);
      return n;
    }
    return totalSpecies;
  }, [inFamilyFocus, focusedFamilyNode, focusedClassId, focusedClassNode, totalSpecies]);
  const hasContinentData = selected?.rank === "SPECIES" || selected?.rank === "SUBSPECIES";

  if (showSplash) {
    return <div style={{ background: "#0f1117", color: "#e2e8f0", height: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1.5rem" }}>
      <style>{`
        @keyframes pulse-dot { 0%, 80%, 100% { opacity: 0.2; } 40% { opacity: 1; } }
        .pulse span { animation: pulse-dot 1.4s ease-in-out infinite; }
        .pulse span:nth-child(2) { animation-delay: 0.2s; }
        .pulse span:nth-child(3) { animation-delay: 0.4s; }
      `}</style>
      <div style={{ fontSize: "1.5rem", fontWeight: 300, letterSpacing: "0.15em", textTransform: "uppercase", opacity: 0.8 }}>Systema Naturæ</div>
      <div className="pulse" style={{ color: "#64748b", fontSize: "0.9rem" }}>
        Loading<span>.</span><span>.</span><span>.</span>
      </div>
    </div>;
  }

  return (
    <ColorRegistryContext.Provider value={colorRegistry}>
    <DescriptionGateProvider
      hideThinDescriptions={options.hideThinDescriptions}
      minDescriptionLength={options.minDescriptionLength}>
    <div style={{
      display: "flex",
      flexDirection: "column",
      height: "100vh",
      background: "#0f1117",
      color: "#e0e0e0",
      fontFamily: "'SF Pro Text', 'Helvetica Neue', system-ui, sans-serif",
    }}>
      {/* Header */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 20px",
        borderBottom: "1px solid #1e2030",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: 18, fontWeight: 600, letterSpacing: "-0.01em" }}>Systema Naturae</span>
            {(inFamilyFocus || focusedClassId) && (
              <span style={{ fontSize: 13, color: "#555" }}>
                {inFamilyFocus
                  ? `${focusedFamilyNode?.commonName ?? focusedFamilyNode?.name ?? ""} · ${contextSpecies.toLocaleString()} species`
                  : (focusedClassNode?.commonName ?? focusedClassNode?.name ?? "")}
              </span>
            )}
          </div>
          <div style={{ marginTop: 6 }}>
            <KingdomSwitcher current={kingdom} />
          </div>
          {!inFamilyFocus && taxonomyData?.rankCounts && (
            <div style={{
              display: "flex",
              alignItems: "center",
              marginTop: 5,
              background: "#141420",
              borderRadius: 6,
              padding: "3px 12px",
              gap: 0,
              flexWrap: "wrap",
            }}>
              {RANK_ORDER.filter(r => taxonomyData.rankCounts![r] > 0).map((rank, i) => {
                const count = taxonomyData.rankCounts![rank];
                const color = RANK_COLORS[rank] ?? "#888";
                const isKingdom = rank === "KINGDOM";
                const label = isKingdom
                  ? `Kingdom: ${taxonomyData.commonName || taxonomyData.name}`
                  : `${RANK_LABELS[rank]}: ${count.toLocaleString()}`;

                return (
                  <span key={rank} style={{ display: "inline-flex", alignItems: "center" }}>
                    {i > 0 && <span style={{ color: "#3a3a4a", fontSize: 11, margin: "0 6px", userSelect: "none" }}>&gt;</span>}
                    {isKingdom ? (
                      <button
                        onClick={() => handleSelect(taxonomyData)}
                        title="Reset to root overview"
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          cursor: "pointer",
                          color: "#c0a070",
                          fontSize: 11,
                          fontWeight: 600,
                          lineHeight: 1.4,
                          transition: "color 0.15s",
                        }}
                        onMouseEnter={e => { e.currentTarget.style.color = "#e0c080"; }}
                        onMouseLeave={e => { e.currentTarget.style.color = "#c0a070"; }}
                      >
                        {label}
                      </button>
                    ) : (
                      <span style={{
                        color,
                        fontSize: 10,
                        lineHeight: 1.4,
                        opacity: 0.85,
                      }}>
                        {label}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          )}
          {speciesOfTheDay && (
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ fontSize: 11, color: "#556" }}>✦</span>
              <button
                onClick={() => setShowSotd(true)}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12, color: "#4a5070", letterSpacing: "0.01em" }}
                onMouseEnter={e => { e.currentTarget.style.color = "#7080a0"; }}
                onMouseLeave={e => { e.currentTarget.style.color = "#4a5070"; }}
              >
                {speciesOfTheDay.commonName ?? speciesOfTheDay.name}
              </button>
              <span style={{ fontSize: 12, color: "#222" }}>—</span>
              <span style={{ fontSize: 12, color: "#333", fontStyle: "italic" }}>{speciesOfTheDay.name}</span>
            </div>
          )}
          {todaysDays.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ fontSize: 11, color: "#5a9a5a" }}>🌿</span>
              <button
                onClick={() => setShowDays(true)}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12, color: "#4a7a4a", letterSpacing: "0.01em" }}
                onMouseEnter={e => { e.currentTarget.style.color = "#6a9a6a"; }}
                onMouseLeave={e => { e.currentTarget.style.color = "#4a7a4a"; }}
              >
                {new Date().toLocaleDateString("en-US", { month: "long", day: "numeric" })}
              </button>
              <span style={{ fontSize: 12, color: "#333" }}>·</span>
              {todaysDays.map((d, i) => (
                <span key={d.id} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  {i > 0 && <span style={{ fontSize: 12, color: "#333" }}>·</span>}
                  <button
                    onClick={() => d.relatedFamilies?.[0] ? setFocus(d.relatedFamilies[0].slug) : setShowDays(true)}
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12, color: "#6aaa6a", letterSpacing: "0.01em" }}
                    onMouseEnter={e => { e.currentTarget.style.color = "#8acc8a"; }}
                    onMouseLeave={e => { e.currentTarget.style.color = "#6aaa6a"; }}
                  >
                    {d.title}
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
        <SearchBox data={taxonomyData} onNavigate={navigateTo} manifest={manifest} />
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button
            onClick={() => setShowInfo(o => !o)}
            title="About Systema Naturae"
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 34,
              height: 34,
              padding: 0,
              borderRadius: 6,
              border: "1px solid",
              borderColor: showInfo ? "#3a3d50" : "#1e2030",
              background: showInfo ? "#1e2030" : "transparent",
              color: showInfo ? "#c0c0d8" : "#444",
              cursor: "pointer",
              fontSize: 15,
            }}
            onMouseEnter={e => { if (!showInfo) e.currentTarget.style.color = "#888"; }}
            onMouseLeave={e => { if (!showInfo) e.currentTarget.style.color = "#444"; }}
          >
            ⓘ
          </button>
          <button
            onClick={() => setShowEponyms(o => !o)}
            title="Species named after people"
            style={{
              ...btnBase,
              borderColor: showEponyms ? "#3a3d50" : "#1e2030",
              background: showEponyms ? "#1e2030" : "transparent",
              color: showEponyms ? "#c0c0d8" : "#555",
            }}
            onMouseEnter={e => { if (!showEponyms) e.currentTarget.style.color = "#888"; }}
            onMouseLeave={e => { if (!showEponyms) e.currentTarget.style.color = "#555"; }}
          >
            Eponyms
          </button>
          <button
            onClick={() => setShowCoverage(o => !o)}
            title="Taxonomy coverage"
            style={{
              ...btnBase,
              borderColor: showCoverage ? "#3a3d50" : "#1e2030",
              background: showCoverage ? "#1e2030" : "transparent",
              color: showCoverage ? "#c0c0d8" : "#555",
            }}
            onMouseEnter={e => { if (!showCoverage) e.currentTarget.style.color = "#888"; }}
            onMouseLeave={e => { if (!showCoverage) e.currentTarget.style.color = "#555"; }}
          >
            Coverage
          </button>
          <button
            onClick={() => setShowSources(o => !o)}
            title="Data sources"
            style={{ ...btnBase, borderColor: showSources ? "#3a3d50" : "#1e2030", background: showSources ? "#1e2030" : "transparent", color: showSources ? "#c0c0d8" : "#555" }}
          >
            Sources
          </button>
          <button
            onClick={() => setShowWheel(true)}
            title="Wheel of Nature"
            style={{
              ...btnBase,
              border: "1px solid",
              borderColor: showWheel ? "#3a3d50" : "#1e2030",
              background: showWheel ? "#1e2030" : "transparent",
              color: showWheel ? "#c0c0d8" : "#555",
            }}
            onMouseEnter={e => { if (!showWheel) e.currentTarget.style.color = "#888"; }}
            onMouseLeave={e => { if (!showWheel) e.currentTarget.style.color = "#555"; }}
          >
            Wheel
          </button>
          <div style={{ marginRight: 4 }}>
            <OptionsPanel options={options} onChange={setOptions} />
          </div>
          <button
            onClick={() => setShowDays(o => !o)}
            title="International Nature Days"
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 34,
              height: 34,
              padding: 0,
              borderRadius: 6,
              border: "1px solid",
              borderColor: showDays ? "#3a3d50" : "#1e2030",
              background: showDays ? "#1e2030" : "transparent",
              color: showDays ? "#c0c0d8" : "#444",
              cursor: "pointer",
            }}
            onMouseEnter={e => { if (!showDays) e.currentTarget.style.color = "#888"; }}
            onMouseLeave={e => { if (!showDays) e.currentTarget.style.color = "#444"; }}
          >
            <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" />
              <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
            </svg>
            {todaysDays.length > 0 && (
              <span style={{
                position: "absolute",
                top: 5,
                right: 5,
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "#80b880",
                border: "1.5px solid #0f1117",
              }} />
            )}
          </button>
          {inFamilyFocus && (
            <button
              onClick={handleCollapseFamily}
              style={{ ...btnBase, borderColor: "#303048", background: "#141420", color: "#8899cc", marginRight: 4 }}
            >
              ← All families
            </button>
          )}
          {!inFamilyFocus && focusedClassId && (
            <button
              onClick={handleCollapseClass}
              style={{ ...btnBase, borderColor: "#303048", background: "#141420", color: "#8899cc", marginRight: 4 }}
            >
              ← All classes
            </button>
          )}
          {/* View Mode */}
          {(["graph", "book"] as const).map(v => (
            <button
              key={v}
              onClick={() => setViewMode(v)}
              style={{
                ...btnBase,
                borderColor: viewMode === v ? "#3a3d50" : "#1e2030",
                background: viewMode === v ? "#1e2030" : "transparent",
                color: viewMode === v ? "#e0e0e0" : "#555",
              }}
            >
              {v === "graph" ? "📊 Graph" : "📖 Book"}
            </button>
          ))}
        </div>
      </div>

      {/* Main */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        <div style={{ flex: 1, overflow: "hidden", position: "relative" }}>
          {viewMode === "graph" ? (
            <FamilyTree
              data={filteredTreeData}
              layout={layout}
              onSelect={handleSelect}
              selectedId={selected?.id ?? null}
              pendingZoomId={pendingZoomId}
              highlightedNodeIds={highlightedNodeIds}
              colorTheme={colorTheme}
              focusedFamilySlug={focusedFamilySlug}
              focusedClassId={focusedClassId}
              collapseThreshold={options.collapseLarge ? options.collapseThreshold : 99999}
              nodeScale={options.nodeScale}
              treeRotation={treeRotation}
              tooltipTargetId={tooltipTargetId}
              onReady={() => setTreeReady(true)}
            />
          ) : (
            <BookReadingPane
              kingdom={kingdom}
              // buildData stamps every node with its order (lowercase id
              // stem, e.g. "carnivora") and family, so the book opens on the
              // chapter the reader is actually looking at rather than at
              // chapter one. Falls back to the part's first chapter when
              // nothing is selected.
              orderName={selected?.orderName ?? null}
              focusFamilySlug={
                selectedInTree?.familySlug ?? (inFamilyFocus ? focusedFamilySlug : undefined) ?? undefined
              }
              hideThinDescriptions={options.hideThinDescriptions}
              minDescriptionLength={options.minDescriptionLength}
            />
          )}
          {viewMode === "graph" && (
            <>
              {showSidebar && (
                <div style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  bottom: 0,
                  width: 220,
                  background: "rgba(10,10,20,0.85)",
                  borderRight: "1px solid #1e2030",
                  overflow: "hidden",
                  zIndex: 10,
                }}>
                  <div style={{
                    position: "absolute",
                    top: 4,
                    right: 4,
                    zIndex: 11,
                  }}>
                    <button
                      onClick={() => setShowSidebar(false)}
                      title="Close sidebar"
                      style={{
                        background: "none",
                        border: "none",
                        color: "#555",
                        cursor: "pointer",
                        fontSize: 14,
                        padding: "2px 6px",
                        borderRadius: 3,
                        lineHeight: 1,
                      }}
                      onMouseEnter={e => { e.currentTarget.style.color = "#ccc"; }}
                      onMouseLeave={e => { e.currentTarget.style.color = "#555"; }}
                    >
                      ✕
                    </button>
                  </div>
                  <TaxonomySidebar
                    data={taxonomyData}
                    focusedClassId={focusedClassId}
                    focusedFamilySlug={focusedFamilySlug}
                    selectedId={selected?.id ?? null}
                    onSelect={handleSelect}
                    onFocusFamily={setFocus}
                    onFocusClass={setFocusedClass}
                  />
                </div>
              )}
              {/* Taxonomy sidebar toggle — top-left */}
              <button
                onClick={() => setShowSidebar(o => !o)}
                title="Taxonomy sidebar"
                style={{
                  position: "absolute",
                  top: 12,
                  left: 12,
                  zIndex: 20,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 36,
                  height: 36,
                  padding: 0,
                  borderRadius: 6,
                  border: "1px solid",
                  borderColor: showSidebar ? "#4a4d60" : "#2a2a3a",
                  background: showSidebar ? "#1e2030" : "rgba(15,17,23,0.7)",
                  color: showSidebar ? "#e0e0e8" : "#777",
                  cursor: "pointer",
                  fontSize: 18,
                  backdropFilter: "blur(4px)",
                  transition: "border-color 0.15s, background 0.15s",
                }}
                onMouseEnter={e => { if (!showSidebar) { e.currentTarget.style.borderColor = "#3a3a4a"; e.currentTarget.style.color = "#999"; } }}
                onMouseLeave={e => { if (!showSidebar) { e.currentTarget.style.borderColor = "#2a2a3a"; e.currentTarget.style.color = "#777"; } }}
              >
                ☰
              </button>
              {/* Details panel toggle — top-right */}
              <button
                onClick={() => setShowRightSidebar(o => !o)}
                title="Toggle details panel"
                style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  zIndex: 20,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 36,
                  height: 36,
                  padding: 0,
                  borderRadius: 6,
                  border: "1px solid",
                  borderColor: showRightSidebar ? "#4a4d60" : "#2a2a3a",
                  background: showRightSidebar ? "#1e2030" : "rgba(15,17,23,0.7)",
                  color: showRightSidebar ? "#e0e0e8" : "#777",
                  cursor: "pointer",
                  fontSize: 18,
                  backdropFilter: "blur(4px)",
                  transition: "border-color 0.15s, background 0.15s",
                }}
                onMouseEnter={e => { if (!showRightSidebar) { e.currentTarget.style.borderColor = "#3a3a4a"; e.currentTarget.style.color = "#999"; } }}
                onMouseLeave={e => { if (!showRightSidebar) { e.currentTarget.style.borderColor = "#2a2a3a"; e.currentTarget.style.color = "#777"; } }}
              >
                ☰
              </button>
              <div style={{
                position: "absolute",
                bottom: 16,
                left: 16,
                display: "flex",
                gap: 4,
                background: "rgba(10,10,20,0.6)",
                borderRadius: 6,
                padding: 4,
              }}>
                {(["radial", "vertical"] as const).map(l => (
                  <button
                    key={l}
                    onClick={() => setLayout(l)}
                    style={{
                      border: "none",
                      borderRadius: 4,
                      padding: "4px 10px",
                      fontSize: 11,
                      cursor: "pointer",
                      background: layout === l ? "#2a2a3a" : "transparent",
                      color: layout === l ? "#e0e0e0" : "#555",
                      transition: "all 0.15s",
                    }}
                    onMouseEnter={e => { if (layout !== l) e.currentTarget.style.color = "#888"; }}
                    onMouseLeave={e => { if (layout !== l) e.currentTarget.style.color = "#555"; }}
                  >
                    {l === "radial" ? "⊕ Radial" : "⇒ Vertical"}
                  </button>
                ))}
              </div>
              <div style={{
                position: "absolute",
                bottom: 16,
                right: 16,
                width: 96,
                height: 110,
                pointerEvents: "none",
              }}>
                <div style={{
                  position: "absolute",
                  inset: 6,
                  borderRadius: "50%",
                  background: "rgba(10,10,20,0.55)",
                }} />
                <img
                  src={`${import.meta.env.BASE_URL}black-cat-studio.svg`}
                  alt="Black Cat Studio"
                  style={{ width: "100%", height: "100%", position: "relative" }}
                />
              </div>
              <div style={{
                position: "absolute",
                bottom: 10,
                right: 118,
                fontSize: 10,
                color: "#2a2a3a",
                fontFamily: "'SF Mono', 'SF Pro Text', monospace",
                lineHeight: 1.5,
                textAlign: "right",
                pointerEvents: "none",
                userSelect: "none",
              }}>
                <div>{formattedDatetime}</div>
                <div>{totalNodes.toLocaleString()} nodes</div>
              </div>
              {!treeReady && (
                <div style={{
                  position: "absolute",
                  inset: 0,
                  background: "#0f1117",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "1.5rem",
                  zIndex: 100,
                }}>
                  <style>{`
                    @keyframes pulse-dot { 0%, 80%, 100% { opacity: 0.2; } 40% { opacity: 1; } }
                    .pulse-load span { animation: pulse-dot 1.4s ease-in-out infinite; }
                    .pulse-load span:nth-child(2) { animation-delay: 0.2s; }
                    .pulse-load span:nth-child(3) { animation-delay: 0.4s; }
                  `}</style>
                  <div style={{ fontSize: "1.5rem", fontWeight: 300, letterSpacing: "0.15em", textTransform: "uppercase", opacity: 0.8 }}>Systema Naturæ</div>
                  <div className="pulse-load" style={{ color: "#64748b", fontSize: "0.9rem" }}>
                    Rendering<span>.</span><span>.</span><span>.</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Details sidebar - graph mode only; book mode is a full-width
            reading column until a book-mode panel is designed */}
        {showRightSidebar && viewMode === "graph" && (
          <div style={{
            width: 380,
            borderLeft: "1px solid #1e2030",
            display: "flex",
            flexDirection: "column",
            flexShrink: 0,
          }}>
            {inFamilyFocus && hasContinentData && (
              <HabitatMap
                selectedContinents={selected?.continents ?? []}
                highlightedContinent={highlightedContinent}
                onContinentClick={c => setHighlightedContinent(prev => prev === c ? null : c)}
              />
            )}
            {selected && navContext && (
              <>
                <StatisticsHeader path={breadcrumbPath} onSelect={handleSelect} />
                <NodeNav
                  parent={navContext.parent}
                  siblings={navContext.siblings}
                  index={navContext.index}
                  onNavigate={handleSelect}
                  breadcrumbPath={breadcrumbPath}
                  colorTheme={colorTheme}
                />
              </>
            )}
            <div ref={sidebarScrollRef} style={{ flex: 1, overflowY: "auto" }}>
              <UnifiedInfoPanel
                node={selectedInTree}
                onSelect={handleSelect}
                findNodeById={findNodeById}
                findNodeByName={findNodeByName}
                onFocusFamily={slug => setFocus(slug)}
                focusedFamilySlug={focusedFamilySlug}
              />
            </div>
          </div>
        )}
      </div>
      {showInfo && <InfoModal onClose={() => setShowInfo(false)} />}
      {showDays && <InternationalDaysModal kingdom={kingdom} onClose={() => setShowDays(false)} onNavigate={slug => { setFocus(slug); setShowDays(false); }} />}
      {showSotd && speciesOfTheDay && (
        <SpeciesOfTheDayModal
          species={speciesOfTheDay}
          onClose={() => setShowSotd(false)}
          onNavigate={(slug, nodeId) => { navigateTo(slug, nodeId); setShowSotd(false); }}
        />
      )}
      {showEponyms && (
        <EponymModal
          data={taxonomyData}
          onClose={() => setShowEponyms(false)}
          onNavigate={(slug, nodeId) => { navigateTo(slug, nodeId); setShowEponyms(false); }}
        />
      )}
      {showCoverage && (
        <CoverageModal
          data={taxonomyData}
          onClose={() => setShowCoverage(false)}
          onFocusFamily={slug => { setFocus(slug); setShowCoverage(false); }}
          initialFamilySlug={focusedFamilySlug}
          initialClassId={focusedClassId}
          kingdom={kingdom}
        />
      )}
      {showSources && <SourcesModal key={kingdom} kingdom={kingdom} onClose={() => setShowSources(false)} />}
      {showWheel && (
        <WheelOfNature
          data={taxonomyData}
          onClose={() => setShowWheel(false)}
          onNavigate={(slug, nodeId) => { navigateTo(slug, nodeId); setShowWheel(false); }}
        />
      )}
    </div>
    </DescriptionGateProvider>
    </ColorRegistryContext.Provider>
  );
}
