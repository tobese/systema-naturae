# Systema Naturae

Interactive taxonomy portal. Each family lives in its own directory under `taxonomy/`; the portal aggregates them at build time.

> Navigation architecture documented in [`docs/navigation.md`](docs/navigation.md).

> ## 📥 Running the import pipeline
>
> The day-to-day "add more species" loop — discovering new datasets,
> triaging them, downloading, transforming, applying — is a running system
> with its own state, not a set of scripts to improvise. **Before writing
> any new discovery/triage/fetch script, read
> [`docs/import.md`](docs/import.md) section 11** ("Queue-driven import
> pipeline") and [`docs/dataset-inbox.md`](docs/dataset-inbox.md), and run
> `python3 scripts/sourceQueue.py report` to see what's already in flight.
> In short: `services/import-ordinator` (`--loop`, under `caffeinate` on
> macOS, dashboard on `:8090`) drives the whole thing. It drains the queue
> (download, transform, apply) itself under `maintenanceLock`, then calls
> `pipelineOrchestrator.py --side-tasks` for refill, needs-rerun and the
> pending-family sweep. It needs `services/importwrite` running **on Macie**
> against this checkout (`IMPORTWRITE_URL=http://localhost:8089`). (Moving to
> biggie since 2026-12-25: see BACKLOG.md.) Never run `pipelineOrchestrator.py --loop`
> alongside it — both would drain `downloaded`. A human's job is watching
> the dashboard and making the candidate/decline/block judgement calls that
> `triaged` state exists for. Cross-kingdom homonym calls are recorded in
> `data/cross-kingdom-homonym-decisions.json`; `importTransformed.py` drops
> any record that would re-create a placement removed there.
> Discovery (`scripts/triageNext.py`) already covers ChecklistBank, which is
> where the great majority of candidate checklists live — **do not build a
> second discovery path against another catalog (GBIF's dataset search,
> etc.) without first checking `scripts/sources.py`'s `manifest.json` and
> `docs/dataset-inbox.md`'s history**: other catalogs frequently mirror a
> dataset ChecklistBank already serves under a different key, and
> `sourceQueue.py add`'s manifest-overlap check is a heuristic safety net
> (title/DOI/key matching), not a substitute for that look — it already
> missed a same-source GBIF re-add once (2026-10-22) and, title-matching
> alone, again (2026-10-25: 16 already-held/already-decided sources
> re-queued under fresh GBIF keys before anything was applied).

> ## 🚫 No LLM-generated content
>
> **No language model may write, infer, synthesise or guess anything in this
> tree — not species, not names, not descriptions, not taxonomy.** Decided
> 2026-10-17.
>
> Every node has to trace to a source a reader can check: a dataset with an
> identifier, an article, a registry. A model output has none of those, so it
> cannot be cited, cannot be re-checked when the source is revised, and cannot be
> told apart from a confident invention. A taxonomy that is wrong in a
> reproducible way is repairable; one that is wrong in a plausible way is not.
>
> In practice:
>
> - **Do not run `importFamily.ts`** — the Ollama gap-fill importer. It is the
>   only LLM writer in the tree and it is retired. `make import`,
>   `make import-steamie` and `docs/import.md`'s Ollama section are dead ends.
> - **Do not start Ollama** to fill gaps. Gap-filling is done from sources:
>   a dataset we have not imported yet, or an `UNRESOLVED_TAXON` that a name-index
>   rebuild can resolve.
> - **101 nodes** still carry `sourcedFrom: "ollama"` from the last run before
>   this decision (in `cardinalidae`, `passerellidae`, `aegothelidae` and others).
>   They are template-generated boilerplate, not researched text. Removing them
>   is tracked in `BACKLOG.md`.
> - Ollama may still be used for **development tooling that never touches the
>   tree** — nothing in this repo currently relies on that, so prefer not to.
>
> The trees on the machines under the desk still run Ollama for other projects;
> that is not a licence to use it here.

> ## 🚫 Bacteria and viruses: import yes, portal no
>
> **2026-10-30: only the portal is on hold.** Scaffolding new bacteria/virus
> families is in scope too. **Since 2026-12-26 one writer takes all eight
> kingdoms:** biggie's importwrite runs with `SN_WRITE_KINGDOMS` naming the six
> portal kingdoms plus `bacteria,viruses`, and q-bert, which filled the two
> before, is out of the setup. The writer partition (`scripts/writerKingdoms.py`)
> stays: unset still means the six portal kingdoms, so a checkout that doesn't
> name the two never writes them. Details at the top of
> [`docs/bacteria-and-viruses.md`](docs/bacteria-and-viruses.md).
> The paragraphs below predate this, and their "merge into existing families
> only" no longer applies.
>
> Decided **2026-10-04**, reaffirmed 2026-10-17, **partially lifted 2026-10-25.**
> Importing the two kingdoms is now in scope whenever a source offers them —
> they kept arriving anyway (NCBI/ENA runs bucketed ~200k of them as
> UNRESOLVED KINGDOM in one week) and there is no reason to keep refusing data
> we already have in hand. **Scaffolding, building and deploying either
> kingdom stay on hold** — that half of the original decision is unchanged.
> The reasoning and the measurements are in
> [`docs/bacteria-and-viruses.md`](docs/bacteria-and-viruses.md).
>
> - **`kingdom-config.json` still declares six kingdoms and must keep
>   declaring six.** Adding `bacteria` or `viruses` there is not a missing
>   feature to be completed — it is the build/deploy half of the hold being
>   lifted without that decision being made. The config is what
>   `buildAllKingdoms.sh`, `tree.kingdom_names()`, `verifyTree` and
>   `sanity_scan` all read, so the six-kingdom list *is* the enforcement for
>   everything build-side — none of those four have changed.
> - **What changed:** `scripts/importColChecklist.py` now recognises
>   `bacteria`/`viruses` as valid *import* targets via a hardcoded
>   `BACTERIA_VIRUSES_INPUT` side-channel (mirroring `post-import.sh`'s
>   existing `SN_INPUT` override for the build side, just in the opposite
>   direction) — writing `portal/data/taxonomy-{bacteria,viruses}.json` and
>   the matching `taxonomy/{bacteria,viruses}/.../src/data/*.json` family
>   files directly, never touching `kingdom-config.json`. This only **merges
>   into families that already exist** on disk (the 3,784 bacteria + 393
>   viruses families from the original q-bert import, below) — a source
>   offering a genuinely new family still gets refused/unresolved, same as
>   any other kingdom, because scaffolding a new family is a taxonomy
>   decision this hold still defers.
> - **The family files already on disk are a known artefact, not an oversight.**
>   An import ran on q-bert (`Import NCBI bacteria/viruses + GTDB`) and left
>   3,784 bacteria and 393 viruses families committed under `taxonomy/`. They
>   are still unreachable from the portal: not in `kingdom-config.json`, so
>   not grafted, not built, not deployed, and invisible to `make check` and
>   `dedupeSpeciesAcrossFamilies.py` — only now they keep growing as more
>   sources are imported against them.
> - **Sources stay registered as before.** `ncbi-taxonomy`, `ictv-msl`, `gtdb`
>   and `wikidata-species` are recorded in the manifest.
> - The rank question is settled for bacteria and still open for viruses — see
>   *Settled* in that doc. It no longer blocks import (merging into an
>   existing family doesn't require re-deriving its rank), only scaffolding
>   a brand-new family and the build/deploy decision.
>
> `scripts/post-import.sh` is the one place that names these two kingdoms
> explicitly, and it appends them to the config list on purpose so a backfill
> run does not silently skip work already on disk. Read it before "fixing" it.

> **⚠️ Six kingdoms, one system.** `portal/data/kingdom-config.json` declares
> `animalia`, `plantae`, `fungi`, `chromista`, `protozoa` and `archaea`. They are
> peers: each has its own taxonomy input, its own colour registry and its own
> output directory, and all are built the same way by the same code. The
> restructure that used to be planned here is done — every family now lives at
> `taxonomy/<kingdom>/<phylum>/<class>/<order>/<family>/`, and there are no
> family directories at the repo root.
>
> The live/deployed portal is still **animalia only**; the other five are built
> on demand (`npm run build:plantae` and siblings). Their inputs are separate
> files — do not graft plant nodes into `taxonomy.json` or vice versa.

> ## 🔒 No concurrent writers to taxonomy.json / family files
>
> Decided **2026-10-23**, after a resync fix got silently clobbered and had to
> be redone from scratch overnight: `scripts/pipelineOrchestrator.py` (via
> `pendingFamilyWatcher`) writes `taxonomy.json`, the per-kingdom
> `taxonomy-<kingdom>.json` files and family files every ~60s while it's
> running. A maintenance pass (`resyncFamilyCounts.py --apply`,
> `dedupeSpeciesAcrossFamilies.py --apply`) reads and rewrites the same files.
> With no coordination, whichever finishes last wins and the other's change is
> gone with no error — the exact same "understated" counts kept reappearing,
> identically, run after run, because the orchestrator's next cycle was
> overwriting the fix as fast as it landed.
>
> **The rule:** no two processes write these files at once. `scripts/maintenanceLock.py`
> is the one lock for this — a maintenance pass holds it for its whole run
> (`maintenanceLock.hold_exclusive()`), the orchestrator takes a non-blocking
> shot each cycle (`maintenanceLock.try_nonblocking()`) and skips that cycle's
> writes entirely rather than blocking the loop or racing. `resyncFamilyCounts.py`
> and `dedupeSpeciesAcrossFamilies.py --apply` already hold it; any new script
> that writes `taxonomy.json`, `taxonomy-<kingdom>.json` or a family file in a
> read-modify-write pass must hold it too. A one-off import that only appends
> new species (not reconciling against a prior read of the whole file) is lower
> risk but should still prefer holding it when run alongside the live pipeline.
>
> **Run maintenance through `scripts/maintenanceSession.py --run "<cmd>"`**
> (2026-10-31). Holding the lock only while writing let the ordinator write
> again before anything was checked — three new authority collisions landed
> between a dedupe and its `verifyTree`. A session holds the lock across a start
> gate (`make species-parquet` + a `verifyTree` baseline; nothing runs unless
> the parquet is fresh), the commands, and a second parquet rebuild + verify.
> If any invariant got worse it leaves `data/.maintenance.hold`, which keeps the
> pipeline (Python and Go) out until `maintenanceSession.py --release`. Scripts
> that take the lock themselves run fine inside it (holder pid is inherited).

## Licences: per part, the compilation CC BY 4.0

Decided 2026-11-02. The project is **non-commercial**. Every record keeps its
sources' ids and each source's own licence applies to what comes from it; what
the project adds is **CC BY 4.0** (`DATA_LICENSE.md`). NC sources may be used
(prefer the open version where both exist), but are never taken automatically:
measured, taken by hand, recorded in `docs/licence-issues.md` (Policy) and the
manifest, and shown by licence in the portal's Contributors view. The licence
that counts is the one **the archive we took** states (`make contributors`
reads it; `data/licence-crosscheck.json` compares it with what we recorded and
what ChecklistBank says now). The code is MIT (`LICENSE`).

## Git: code and data land in separate commits

Decided 2026-11-02. A commit is either **code** or **data**, never both.

- **Data** is whatever the pipeline or a maintenance run writes:
  `taxonomy/<the six kingdoms>/`, the skeleton files in `portal/data`,
  `data/source-queue/`, `data/authors/`, and the shared logs
  `data/import-log.jsonl` / `data/pipeline-events.jsonl`. It lands only through
  `scripts/landTree.py`, which builds the commit on origin/main in a temporary
  index, merges the logs line by line and refuses code paths.
- **Code** is everything written by hand: `scripts/`, `services/`,
  `portal/src`, `portal/scripts`, `shared/`, docs, `Makefile`, config. It is
  committed from a scratch worktree or the test clone (`/Volumes/MacieExternal/sn-test`)
  on top of origin/main, **never in Macie's live checkout**, where the ordinator writes.
- Reports generated by a script (`sources-report.json`, `contributors-*.json`,
  `data/licence-crosscheck.json`, logos) ride with the code commit that adds or
  changes their generator. A routine refresh later is its own small
  "Regenerate …" commit.
- **Order: code first, then data**, so CI shows what each did on its own. A
  data commit that needs new code is only built after that code is on origin.
- **Small commits.** Land data at least daily, and split a big landing by
  kingdom (`landTree.py --kingdom plantae --no-shared`, then the next). The
  2026-11-02 landing was 15,339 files after two days, and its CI result could
  not say which part did what. Uncommitted volume is also what makes `git
  status` slow: git re-hashes every changed file (minutes at 17k files, seconds
  at a few hundred). `git status -- <dir>` limits it to one directory.
- **No push onto red CI.** `scripts/hooks/pre-push` (installed with `git config
  core.hooksPath scripts/hooks`, on every checkout including biggie's and the
  test clone) refuses a push to main unless the verify run for origin/main's
  head succeeded. It also refuses while that run is still going (`gh run
  watch`). A push that is the fix goes through with
  `SN_PUSH_OVER_RED="<why>" git push`, logged in `.git/push-gate.log`.
  The same hook warns when a pushed file passes 90 MiB and refuses at 99
  (GitHub rejects anything over 100 MiB; the override does not apply).
  Asteraceae is 76 MB (2026-11-02). The answer to a file growing towards the
  limit is splitting it, not Git LFS: every rewrite of a family file would
  count against the LFS quota, and our scripts read blobs straight from git.

**Why:** a data landing touches tens of thousands of family files. Mixed with
code, a regression can't be bisected or reverted without the other half, and a
red `verifyTree` can't be pinned on the code or on the data. Pushing onto a red
main has the same effect over time: the next failure can't be told from the
earlier one.

## Commands

```bash
cd portal && npm run dev          # rebuild the tree, start dev server
cd portal && npm run build        # rebuild the tree, production build
cd portal && npm run build:plantae   # build one non-animal kingdom (SN_KINGDOM=plantae)
cd portal && npm run build:fungi     # …and fungi, chromista, protozoa, archaea
cd portal && npm run build:all    # build every kingdom in kingdom-config.json, then vite build
cd portal && npm run typecheck    # TypeScript check
cd portal && sh scripts/buildData.sh   # rebuild animalia only (fast verify; auto-detects bun vs tsx)
cd portal && SN_KINGDOM=plantae sh scripts/buildData.sh  # rebuild plantae only
cd portal && npm run build:unified     # opt in to writing the monolithic tree
```

`SN_KINGDOM` selects the kingdom (default `animalia`); everything else comes
from `kingdom-config.json`. The npm `build:`/`dev:` scripts and
`buildAllKingdoms.sh` all pass `NODE_OPTIONS=--max-old-space-size=8192`, which
large kingdoms need to avoid OOM.

By default the build writes the **skeleton, the per-order files and the
manifest** — the artifacts the app actually reads. The monolithic
`unified-taxonomy.json` is **opt-in** (`SN_BUILD_UNIFIED=1`), because it is a
hundreds-of-MB file that only the build tooling consumes, and one changed
family forces a full re-serialisation of it. See
[`docs/build-structure.md`](docs/build-structure.md).

Kingdoms are declared in `portal/data/kingdom-config.json` (input file, output suffix,
color registry per kingdom). `buildData.ts` selects the kingdom via `SN_KINGDOM`
(default `animalia`) and reads the rest from that config. The npm `build:`/`dev:`
scripts and `buildAllKingdoms.sh` all pass `NODE_OPTIONS=--max-old-space-size=8192`,
which large kingdoms need to avoid OOM.

## Architecture

```
portal/
  data/
    taxonomy.json              ← animalia source of truth for the tree (edit this)
    taxonomy-<kingdom>.json     ← the other five kingdoms' source of truth
    kingdom-config.json        ← declares the six kingdoms: input file, output suffix, colour registry
    gap-report.json            ← generated by findGaps.ts (per-family gap vs speciesCount)
    worms-candidates.json      ← 758 empty families (speciesCount 0) proposed for WoRMS import (see docs/worms-integration.md)
    international-days.json    ← UN international days for InternationalDaysModal
    sanity-queue.json          ← outstanding sanity issues ([] = clean)
    sanity-issues.json         ← historical full sanity report
    snapshots/                 ← periodic full-tree snapshots
    gbif-cache-<class>.json[.gz]   ← cached GBIF dumps per class/phylum
    gbif-scout-<phylum>.json   ← phylum-level scout output (scoutPhylum.ts)
    namedafter-backup.json     ← backup before namedAfter merges
    kingdoms/<kingdom>/         ← build output that the app does NOT read
      unified-taxonomy.json     ← opt-in monolith (SN_BUILD_UNIFIED=1); testBuild/testDataContract only
      .build-cache/             ← per-family graft cache + state.json (unified freshness)
  public/data/kingdoms/<kingdom>/
    unified-taxonomy-skeleton.json ← what the app loads first
    order-manifest.json        ← maps order id → its file
    orders[-<suffix>]/*.json   ← per-order subtrees, fetched on demand
  scripts/
    buildData.ts               ← grafts family data into the tree + compresses minimal species into speciesList[]; kingdom via SN_KINGDOM + kingdom-config.json
    buildData.sh               ← thin wrapper (auto-detects bun vs tsx)
    buildAllKingdoms.sh        ← loops every kingdom in kingdom-config.json, runs buildData.sh with the 8GB heap
    cacheGbifData.ts           ← download GBIF class cache for fast lookups
    enrichFromWikipedia.ts     ← portal-side Wikipedia enrichment (REST API only; throttled, concurrent)
    enrichHigherRanks.ts       ← Wikipedia descriptions for genus/family/order/phylum nodes
    fetchSpeciesFromApi.ts     ← GBIF + Wikipedia REST API import → family JSON
    findGaps.ts                ← per-family gap report → gap-report.json (SN_KINGDOM=plantae → gap-report-plantae.json)
    generateGapTasks.ts        ← formats gap-report.json → docs/gap-tasks.md (+ POST to phylumProgressd)
    reportPhyla.ts             ← phylum-level gap roll-up → docs/gap-tasks-phyla.md (+ POST to phylumProgressd)
    importFamily.ts            ← RETIRED: LLM gap fill via Ollama. See "No LLM-generated content" above.
    importReport.ts            ← per-import summary
    importSmallGaps.sh         ← batch script for tiny gaps
    scaffoldKingdomTaxonomy.ts ← scaffold a kingdom's taxonomy input from a GBIF cache
    phylumProgressd.ts         ← localhost:9876 daemon that records gap-task POSTs over time
    scheduleEnrichment.sh      ← cron-style batch wrapper
    testBuild.ts               ← integration sanity test (all six kingdoms)
    testDataContract.ts        ← data-contract assertions over the built tree
    testFamilyPaths.ts         ← asserts every family resolves to its taxonomy rank path
    lib/familyPath.ts          ← the ONE authority for family→path resolution; see "How the graft works"
  src/
    colorRegistry.ts           ← one ColorTheme per family appSlug (animalia)
    colorRegistry<Kingdom>.ts  ← the same, per other kingdom
    App.tsx                    ← root: handleSelect dispatch, focus state, keyboard nav
    components/
      BookReadingPane.tsx      ← the book's rendered page
      Breadcrumb.tsx           ← legacy breadcrumb (NodeNav is primary)
      ColorRegistryContext.tsx ← resolves a family slug to its ColorTheme
      CoverageModal.tsx        ← family coverage by class
      EponymModal.tsx           ← browse species by namedAfter; links to Wikipedia
      InfoModal.tsx             ← about/info overlay
      InternationalDaysModal.tsx ← UN species/biodiversity days
      KingdomSwitcher.tsx      ← switch which kingdom's tree is shown
      OptionsPanel.tsx          ← ⚙ gear menu (theme toggle, Wikipedia highlight, etc.)
      SearchBox.tsx            ← global species search
      SpeciesOfTheDayModal.tsx ← daily rotation species spotlight
      StatisticsHeader.tsx     ← breadcrumb / sibling navigator in sidebar
      TaxonomySidebar.tsx      ← sidebar container that hosts StatisticsHeader + NodeNav + UnifiedInfoPanel
      UnifiedInfoPanel.tsx     ← right-hand detail panel for selected node
      WheelOfNature.tsx        ← Tivoli-style spinning wheel: random species discovery
    hooks/
      useUrlState.ts             ← ?family / ?node / ?class param sync, pushState/popstate
      useUnifiedTree.ts          ← tree pruning (overview vs focused), theme + highlight set
      useTaxonomyLoader.ts        ← fetches skeleton + manifest, then order files on demand
      useSpeciesOfTheDay.ts      ← picks the rotating featured species
      useInternationalDays.ts  ← consumes international-days.json
taxonomy/<kingdom>/[<phylum>/][<class>/]<order>/<family>/
  src/data/<family>.json      ← species data, grafted in at build time
  src/App.tsx                 ← standalone family viewer (full-app pattern only)
  src/colors.ts               ← ColorTheme (full-app pattern only)
  vite.config.ts              ← standalone build (full-app pattern only)
  (e.g. taxonomy/animalia/chordata/mammalia/carnivora/felidae/)
shared/
  src/types.ts                ← TaxonNode, ColorTheme interfaces
  src/components/
    FadingImage.tsx           ← image with a cross-fade on load
    FamilyTree.tsx             ← D3 radial/vertical tree; renders hover tooltips
    HabitatMap.tsx             ← continent map
    ImageTabs.tsx              ← image gallery (Wikipedia + Commons category)
    NodeNav.tsx                ← breadcrumb / sibling navigator
  data/
    pending-eponyms.json       ← species with namedAfter in families not yet imported
    wiki-images.json           ← Wikidata sidecar: {qid, image, commonsCat, iucnStatus, rangeMaps}
    wiki-images.json.bak       ← previous snapshot
scripts/                      ← repo-root scripts (mostly Wikipedia / phylum-level / fixes)
  bootstrapAnimalPhyla.ts     ← scaffold a whole phylum from a GBIF/scout cache
  bootstrapClass.ts            ← scaffold a whole class from a GBIF/scout cache
  scoutPhylum.ts               ← discover families/orders for an entire phylum via GBIF
  cacheGbifClass.ts            ← root-side GBIF class cache fetcher
  buildWikipediaDb.py          ← builds /Volumes/WikiDump/wiki-pages.sqlite from raw enwiki dump
  mergeWikiInfoboxes.ts        ← parses infoboxes out of the SQLite DB → shared/data/wiki-images.json
  fetchWikidataImages.ts       ← populates shared/data/wiki-images.json
  mineCommonsCatRangeMaps.ts   ← Phase 1 of habitat-map upgrade: hits Commons API per cached commonsCat, mines range/distribution maps → wiki-images.json.rangeMaps[]
  tailWikiDbProgress.py        ← live progress tail for buildWikipediaDb.py
  watchWikipediaDump.sh        ← waits for the raw dump volume to mount, then runs build
  enrich_*.py                  ← many one-shot enrichment passes (tier1/2/34, near_green, lap2/3, final, …)
  fix_*.py                     ← one-shot sanity fixers (see "Fixing sanity issues" below)
  add_bird_families.py, expand_bird_families.{py,js} ← IOC-family backfill helpers
Makefile                       ← `make enrich` = one pass over the kingdom, not one per class
```

## Graph UI features

The Coverage modal (ⓘ button) shows per-class statistics with sort/filter controls. Rank counts (Phylum, Class, Order, etc.) are stamped on the root node at build time and displayed live in the top header bar.

### Node sizing
`nodeR()` in `FamilyTree.tsx` uses widened radii: family (12), subfamily (9), genus (6.5), species (2.5). Provides clearer hierarchy distinction.

### Family focus pruning
When a family is focused in the tree, all non-focused families' children are pruned to single dots. The focused family gets the full circle naturally without arc remapping.

### Genus rank badge
`UnifiedInfoPanel.tsx` shows a `GENUS` rank badge with accent colour in `GenusPanel`.

### Coverage modal
The ⓘ Coverage button opens a modal with sort/filter controls (Gaps first / A–Z; All / Complete / Partial / Gaps), per-class mini progress bars, and family status tags.

### Wheel of Nature, Statistics Header, Book View, Species of the Day
All shipped — see `portal/src/components/`. Open items live in the root
`BACKLOG.md`, under *Folded in from `docs/backlog.md`*.

## Adding a new family — checklist

1. **`taxonomy/<kingdom>/<phylum>/<class>/<order>/<family>/src/data/<family>.json`** — species data.  
   Root: `{ id, name, rank: "FAMILY", commonName, children: [...] }`  
   Node fields: `lineage`, `continents[]`, `subspeciesCount`, `description`, `namedAfter`, `sourcedFrom`

2. **`portal/data/taxonomy.json`** — add a FAMILY node with `appSlug` and `speciesCount` (real-world total, used by Coverage modal) inside the correct ORDER/CLASS.

3. **`portal/src/colorRegistry.ts`** — add a `ColorTheme` constant and register it in `COLOR_REGISTRY` under the `appSlug` key.

4. Run `cd portal && sh scripts/buildData.sh` to verify — warns on missing data files, prints total node count.

5. **Check `shared/data/pending-eponyms.json`** — if the new family's `familySlug` appears there, add those species with their `namedAfter` field and remove the entry.

6. **Regenerate gap reports** so the new family appears in tracking:
   ```bash
   cd portal
   npx tsx scripts/findGaps.ts
   npx tsx scripts/reportPhyla.ts
   npx tsx scripts/generateGapTasks.ts
   ```

## How the graft works

`buildData.ts` walks `taxonomy.json`, tracking the current KINGDOM, PHYLUM, CLASS and ORDER as it descends. When it hits a FAMILY node with `appSlug`, it resolves the file through `portal/scripts/lib/familyPath.ts` — the single authority for family→path, which walks the KINGDOM and PHYLUM levels too and handles a phylum with no CLASS (Tardigrada resolves under `taxonomy/animalia/tardigrada/`) — then stamps every descendant node with `familySlug`, `className`, `orderName`, and `extinct` (detected from `†` prefix or "extinct"/"fossil" in description), and splices the children in.

After grafting, a **compression pass** walks every GENUS: minimal SPECIES children (no real description, no children of their own) move into a flat `speciesList[]` on the genus, dropping their tree weight. `colorRegistry.ts` uses `familySlug` to look up the `ColorTheme` for rendering.

## Key TaxonNode fields

| Field | Where set | Purpose |
|---|---|---|
| `namedAfter` | family JSON | Person species is named after; shown in tree tooltip and Eponyms modal |
| `familySlug` | buildData.ts | Stamped at build time; used for color lookup and navigation |
| `className`, `orderName` | buildData.ts | Stamped at build time; used by Coverage modal and panels |
| `extinct` | buildData.ts | Auto-detected from `†` prefix or "extinct"/"fossil" in description |
| `sourcedFrom` | importer | `"wikipedia"`, `"gbif"`, `"checklistbank"`, etc. Used by OptionsPanel highlight toggle. `"ollama"` is retired and being removed |
| `iucnStatus` | wiki-images.json merge | IUCN red-list status code (e.g. `LC`, `EN`, `CR`) |
| `speciesCount` | taxonomy.json | Real-world species total for the family (not portal node count) |
| `continents[]` | family JSON | Either continent codes (`"NA"`, `"EU"`) or full names — both accepted |

## Sidecar data: `shared/data/wiki-images.json`

Keyed by scientific name. ~148k entries; ~34k carry an `image` URL, ~33k a `commonsCat`, ~31k an `iucnStatus`, ~10k `rangeMaps`. Populated by `scripts/fetchWikidataImages.ts` from Wikidata SPARQL. Consumed at runtime by `UnifiedInfoPanel` and `ImageTabs`. Kept out of the tree entirely, so neither the skeleton nor the per-order files grow.

## Offline Wikipedia pipeline (Macie only)

A 2026-06-01 enwiki dump lives on external volumes — see global `~/.config/opencode/AGENTS.md` for paths. The pipeline:

1. **`scripts/buildWikipediaDb.py`** parses the raw multistream dump into `/Volumes/WikiDump/wiki-pages.sqlite` (title → wikitext). Use `tailWikiDbProgress.py` to watch progress; `watchWikipediaDump.sh` waits for the volume.
2. **`scripts/mergeWikiInfoboxes.ts`** parses infoboxes out of the SQLite DB and merges descriptions/continents/IUCN into family JSONs.
3. **`scripts/enrichFromWikipedia.ts`** (root) uses the SQLite DB when mounted, falling back to the Wikipedia REST API otherwise. `portal/scripts/enrichFromWikipedia.ts` is the REST-API-only sibling.

Toggle the "Highlight Wikipedia species" checkbox in the ⚙ OptionsPanel to see which species carry `sourcedFrom: "wikipedia"`.

## Family patterns

- **Full sub-app** (`taxonomy/animalia/chordata/mammalia/carnivora/felidae/`, `…/canidae/`) — has `App.tsx`, `colors.ts`, `vite.config.ts`; runs standalone and in the portal. These two are the only ones today.
- **Data-only** (e.g. `taxonomy/animalia/chordata/aves/passeriformes/corvidae/`) — only `src/data/<family>.json`; portal-only until a full app is built.

The Growth tab in the Coverage modal shows the import timeline with cumulative species/node growth, togglable series (cumulative species, per-batch bars, total nodes), and tooltips with batch details.

## Gap tracking

- `portal/scripts/findGaps.ts` → `portal/data/gap-report.json` (per-family `have` / `speciesCount` / `gap`). Kingdom-aware: `SN_KINGDOM=plantae` reads `taxonomy-plantae-snippet.json` and writes `gap-report-plantae.json` (input/output resolved via `kingdom-config.json`).
- `portal/scripts/reportPhyla.ts` → `docs/gap-tasks-phyla.md` (phylum/class roll-up). Also POSTs to `localhost:9876` if `phylumProgressd.ts` is running.
- `portal/scripts/generateGapTasks.ts` → `docs/gap-tasks.md` (per-family TODO list).
- `portal/scripts/phylumProgressd.ts` — long-running daemon that records each POST so progress is graphable over time.

Always run these three after a significant import.

## Fixing sanity issues

**The 2026-06 scan is closed, but the queue is not empty.** The 4,057 historical
issues across 66 families were all resolved and the full report is in
`sanity-issues.json`. Since then the tree grew by ~2.4M species through the COL,
WFO and ITIS imports, which add nodes without common names or continents, so
`make check` currently reports **4,405,405 issues across 12,595 families** —
2,235,877 `MISSING_COMMON_NAME` and 2,163,595 `MISSING_CONTINENTS`, which is
98% of the total and is the expected state for freshly imported taxa rather than
a defect.

`sanity-queue.json` on disk is a **stale snapshot** (last written 2026-10-01,
2,328,798 entries) and does not reflect the current tree. Refresh it with
`python3 scripts/sanity_scan.py taxonomy --write`. `make check` runs the scan
report-only and does not rewrite it.

Run `make check` before committing — it runs the `tree.py` selftest,
`verifyTree`'s nine invariants and the sanity scan in about four minutes, and
`verifyTree` is a non-zero-exit gate. Fix scripts live in `scripts/`:

| Script | Fixes |
|---|---|
| `fix_continents.py` | Replaces abbreviated continent codes (`"EU"` → `"Europe"`) with full names |
| `fix_duplicates.py` | Removes duplicate species entries |
| `fix_empty_genera.py` | Removes genus nodes with no children |
| `fix_lineage.py` | Infers missing `lineage` field from parent genus |
| `fix_subspecies.py` | Adds `subspeciesCount: 0` to species nodes missing it |
| `fix_all_descriptions.py` | Generates descriptions for all species based on lineage/genus |
| `fix_redirect_descriptions.py` | Clears genus-article text off species nodes (the Wikipedia redirect bug) |

**Workflow for a new sanity scan:**
1. Run each fix script from repo root
2. Rebuild and verify: `cd portal && sh scripts/buildData.sh`
3. Update `sanity-queue.json` to reflect remaining issues

## TaxonNode ranks

`KINGDOM` → `PHYLUM` → `CLASS` → `ORDER` → `FAMILY` → `SUBFAMILY` → `GENUS` → `SPECIES` → `SUBSPECIES`  
Also in use: `TRIBE`, `BREED_GROUP`, `BREED`, `HYBRID_GROUP`, `HYBRID`

## Network

All machines on same switch under desk. **All machines run Ollama.**

| Host | OS | User | Purpose |
|---|---|---|---|
| Macie | macOS | tb | Dev machine (this host) + offline Wikipedia DB on external volumes |
| Steamie | Windows 11 | opencode | Ollama server |
| Biggie | Windows 10 | — | Ollama |
| Debbie | Debian | tommy | Ollama + hosts the Docker deploy of this portal (see [`docs/deploy-debbie.md`](docs/deploy-debbie.md)) |

**Note:** Shell tools run as `tb` on Macie. If a host is unreachable via `.local` mDNS, try direct IP — or Tailscale (`<host>.bearded-panga.ts.net`), which has stayed up even when LAN `.local` routing to Debbie was down. SSH password for Steamie: `sshPassword!`. Debbie SSH is user `tommy` with passwordless `sudo ALL`; credentials are in `~/docker-multi-machine/README.md` on Macie, not in this repo.

**Tailscale note:** Always use `localhost` (not `127.0.0.1` or `.local` hostnames) when accessing local dev servers — Tailscale routes interfere with non-localhost addresses.

## Playwright tests

Tests live in `portal/tests/`. Always use an isolated browser context when running Playwright — the default `test` fixture already provides one, but when launching directly via `browser.newContext()` pass `{ storageState: undefined }` to avoid leaking Google/other credentials. Run with:

```bash
cd portal && npx playwright test              # headless
cd portal && npx playwright test --headed     # visible browser
```
