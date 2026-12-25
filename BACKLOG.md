# Backlog


- ~~How is deployment done today? The needed artifacts as I see it is the portal
  and the built files only?~~ **Closed 2026-09-29.** The deployable artifact is the
  image alone — `docker build` self-builds from all six kingdoms out of
  git-tracked source, then `docker save | docker load` and
  `docker compose up -d --no-build`. Written up in `docs/deploy-debbie.md`,
  along with the stale-`COPY . .` hazard that made a green build meaningless and
  the reason the build happens on a dev machine rather than on the target.

## Curated subsets: next steps (added 2026-12-20)

See `docs/curated-subsets.md`. The pruned view is done.
- **Discovery:** list `public/data/subsets/index.json` somewhere in the portal (ⓘ menu or options panel). Today a subset is reachable only by URL.
- **Highlight mode:** show a subset's members highlighted in the full kingdom tree, through `highlightedNodeIds`.
- **Three *Ficus cestrifolia* nodes in Moraceae**, found by the first subset build:
  - `SP_FICUS_CESTRIFOLIA_SCHOTT_EX_SPRENG_` (powo, authority inside `name`);
  - `SP_FICUS_CESTRIFOLIA_SCHOTT` (checklistbank, `authorship: "Schott"`);
  - `SP_FICUS_CESTRIFOLIA_SCHOTT_EX_SPRENG` (checklistbank-1141, `authorship: "Schott ex Spreng."`).

  These are authority variants of one species and look like a case for the duplicate-merge fixers, not a hand edit. The subset pins the POWO/WFO/COL node for now.

## Moving to biggie and the platform's job queue (started 2026-12-25)

The pipeline is moving off Macie: the live checkout to biggie (`/srv/systema-naturae/repo`, sources in
`/srv/systema-naturae/sources`), the ordinator's loop to the platform's job queue (`~/Dev/platform`), with
`importwrite`, `sourceQueue`, `maintenanceLock` and `landTree.py` unchanged. Notes from the first step:

- **Compress before any transfer.** The tree and the sources are almost all text (family JSON, JSONL work
  files): `rsync -z`, or `tar | zstd` for a one-off copy. The home LAN runs at 100 Mbit/s, so an uncompressed
  copy of the tree and sources takes hours. Git's objects are already compressed; the working tree, `work/`
  and the JSONL logs are not. (Archives in `sources/archives` are zips already.)
- **No copy of the Wikipedia dump.** `/Volumes/MacieExternal/enwiki` (25 GB) stays where it is and isn't
  moved: debbie's central wiki (`EnWikiPages` in Postgres, served by `services/wikiserved`, and snedtankt's
  en/sv wikitext and page-to-QID tables) is the one copy. Whatever the offline Wikipedia pipeline
  (`buildWikipediaDb.py`, `enrichFromWikipedia.ts`) needs and that central wiki lacks (e.g. `page_props`)
  belongs there, and the pipeline should read from it instead of its own SQLite.
- **biggie's CPU (Phenom II, 2010) has no SSE4.1/4.2.** PyPI's compiled wheels crash on it with "Illegal
  instruction": numpy comes from Debian, and DuckDB is built from source with
  `-C cmake.define.DUCKDB_OPTIMIZATION_PROFILE=NONE -C cmake.define.NATIVE_ARCH=ON` (its default profile is
  x86-64-v3). Any new compiled dependency needs the same check.

## Open right now (2026-10-05)

### Needs investigation, not another delete

- **WoRMS keeps re-adding `SP_CRATICULA_RIPARIA_HUST_LANGE_BERT` to the wrong
  kingdom** — `taxonomy/plantae/rhodophyta/florideophyceae/corallinales/craticulaceae`
  is a bogus family: *Craticula* is unambiguously a diatom genus
  (chromista/Bacillariophyceae/Stauroneidaceae, ~70 species with rich
  gbif/itis/checklistbank/marinespecies sourceIds there), not a red alga. One
  species (`Craticula riparia`, sourced from `checklistbank-2031`, bare
  `sourceIds`, no cross-authority ids) keeps getting grafted into this wrong
  family every time `pendingFamilyWatcher`'s WoRMS reimport cycle runs — deleted
  three times in one overnight session (2026-10-22/23) and reappeared each
  time within the hour. Deleting the copy is clearly the right call each time
  (not allowlist-worthy — this isn't a genuine homonym, it's a wrong-kingdom
  join), but it doesn't stick because the source scaffold/import path keeps
  reconstituting `taxonomy/plantae/.../craticulaceae` from `checklistbank-2031`
  on every run. The actual fix is upstream: find why `checklistbank-2031`'s
  importer (or whatever scaffolds `FAM_CRATICULACEAE` under Rhodophyta) assigns
  this one species to Corallinales instead of Naviculales/Stauroneidaceae, and
  fix the mapping there — or exclude this family from WoRMS's rescaffold path
  entirely if plantae's craticulaceae was never supposed to exist.

### Blocked on a person — only you can unblock these

- ~~**Request the WoRMS full copy**~~ — **Superseded 2026-10-17, no email
  needed.** Both halves of this item were wrong by the time it was written. The
  blocker is gone: GBIF's DwC-A endpoint does 403 and marinespecies.org does ask
  for a request form, but `https://api.checklistbank.org/dataset/2011/archive.zip`
  answers 200 with no registration — the same register, CC BY, v2026-10-01, and
  the 346 MB archive is on disk. And the gap it was blocking is largely closed
  by imports that landed since: WoRMS measures **82.5% held** today, not the
  17.9% quoted here, and Platyhelminthes is not 0 of 600. What remains is real
  but different in kind — **99,018 new species and 1,124 absent families**, the
  largest single import available, now sitting in the manifest as
  `checklistbank-2011` with status `ready`. Measurements and the retraction are
  in `docs/dataset-inbox.md`, "Triaged 2026-10-17".
- **Email Index Fungorum about the licence** — ChecklistBank records *no
  licence* for Species Fungorum (dataset 1028), which makes it unusable on
  evidence rather than merely unattractive. 30.1% of its species are new to us
  and it is three months old, so on the numbers it is the second-best source in
  its batch. Missouri Botanical Garden runs Index Fungorum **and** Tropicos, so
  one email can also settle whether to take Tropicos' 2021 edition at all.

### Queued — decided, not started

- ~~**Purge the 101 `sourcedFrom: "ollama"` nodes.**~~ **Done 2026-10-18.**
  101 SPECIES nodes across 5 families, 93 of them in `anthribidae`, all of the
  form "*Araeocerodes elongatus* is a araeocerodes species found in its native
  region". Dropped rather than relabelled, per the preference recorded here.
  Zero `sourcedFrom: "ollama"` nodes remain, and none of the 101 names appears
  anywhere else in the tree, so the species are gone rather than relocated.
  `scripts/stripBoilerplate.py` did it; it did not exist when this item was
  written.
- **`parseAllNames.py --split` cannot write a sidecar, and has never run
  successfully.** Two independent faults, each of which makes a correct run look
  like a no-op:
  (a) `if not pairs: ... return 0` sits *before* the block that distributes
  parsed records to sidecars, so whenever every name is already cached -- which
  is every run that does not import new species -- no sidecar is refreshed, ever.
  A family whose file changed without gaining a new name keeps a stale sidecar
  indefinitely, and `nameIndexStatus.py` calls it stale with no way to clear it
  short of a full re-split.
  (b) The distribution loop iterates `family_data_files()`, which returns
  `List[str]` of absolute paths, then reads `fam.sidecar_key` and `fam.path` off
  them. Reaching that line raises `AttributeError`; it is unreachable today only
  because (a) returns first.
  This is why this file previously said `parseAllNames.py --split` "writes
  sidecars directly" -- it does not. `splitNameIndex.py --apply` is the only
  thing that has ever produced sidecars, which is where Macie's 13,991 came from.
  Fix (a) is the load-bearing one and is small: hoist the distribution block
  above the early return, or factor it into a function both paths call.
- **3,413 pending families are now in the tree** and are therefore scaffoldable
  or importable (2,642 of them are gbif-backbone:53147; store re-seeded
  2026-10-21, and 311 plantae, 877 chromista and 1,234 fungi families were
  scaffolded the same day -- the last mostly as empty name-only shells, see
  below; was 154 on 2026-10-18).
  `python3 scripts/pendingFamilies.py report --scaffoldable`. This is the first
  time that report has had anything to say, and it is the whole payoff of
  recording refusals instead of counting them.
- **1,091 of the 1,234 fungal families scaffolded on 2026-10-21 are
  name-only shells with no species and no ancestor chain** -- the backbone
  carries a family-rank row (usually an older or alternate family name whose
  species it files elsewhere) but nothing beneath it. They are real names from
  a real source, so they are kept, but they sit directly under kingdom Fungi,
  which is not where mycology would place them. Decide whether to keep
  accepting empty families at the kingdom root, drop them, or require a
  placement before scaffolding; the same question applies to the 105 plantae
  and 6 chromista shells.
- **`checklistbank-2008` misclassifies `Stictis radiata` as a slime mould.** The
  archive files it under Protozoa > Mycetozoa > Myxomycetes > Physarales >
  Didymiaceae, and scaffolding Didymiaceae on 2026-10-21 unlocked it as a
  protozoan duplicate of the lichen fungus we already hold in
  fungi/Stictidaceae (GBIF Backbone says Fungi). Removed the copy rather than
  allow-list it, the same call made on the EUNIS and OTT cases. Unexamined is
  whether 2008 does this to other ascomycetes; it predates the dataset-scoping
  fix, so check its kingdom column before its next import.
- **Review the GBIF placement diffs.** 34,044 species sit in a different family
  than the GBIF backbone puts them in (4,008 family pairs), logged per species by
  `scripts/importColChecklist.py --diff-log` and grouped in
  [`docs/gbif-placement-diffs.md`](docs/gbif-placement-diffs.md). Not a correctness
  claim either way: our placements mostly come from specialist checklists (COL,
  WoRMS) that split families differently, so each pair is a review question, not
  an error to overwrite. Start with the big ones — Polypodiaceae→Dryopteridaceae
  (1,335), Erebidae→Noctuidae (939), Strabomantidae→Craugastoridae (701) — and
  check whether any is an artefact of our import rather than a source dispute.
  Regenerate with `python3 scripts/placementDiffsReport.py --markdown
  docs/gbif-placement-diffs.md` after re-running the backbone import.
- **Rebuild the name index** — 2,989 family files postdate it after the WFO and
  ITIS imports. `make name-index` (hours; it POSTs every name to GBIF's parser).
- **Sync the name-index cache across Macie ↔ q-bert before any script that needs it runs.**
  Migrated to per-family sidecars under `portal/data/name-parse-index/` plus
  `portal/data/name-parse-index/manifest.json` (13,991 sidecars, ~2.7M records).
  `make split-name-index` ran once; going forward `parseAllNames.py --split`
  writes sidecars directly. `make sync-name-index-to-qbert` / `--from-qbert`
  diff manifests and transfer only changed sidecars via
  `scripts/syncNameIndex.py` instead of shipping the 559MB monolith.
  `python3 scripts/nameIndexStatus.py` reports stale sidecars (342 after recent
  fix runs — rebuild with `make name-index ARGS='--split --workers 6'`).
  The monolith `name-parse-index.jsonl` is still on disk but superseded.
- **1.17M plantae species carry a superseded genus in `lineage`** —
  `Gyroporella pauciforata` has `lineage: "Physoporella"`, so the field is not a
  reliable genus source. `verifyTree.py` reports this as a note rather than a
  failure because it is widespread and pre-existing; the graph reads genus from
  the tree structure instead. Fixing the field wants its own pass, not a
  drive-by during an import.
- ~~**Profile `verifyTree.py` check 2** — it hangs past check 1 at the current
  ~3.8 GB tree (~2.5M species).~~ **Resolved 2026-10-17.** `check_file_counts`
  and `check_missing_lineage` now read from the derived `species.parquet`
  (170 MB, one columnar load ~0.4s) instead of re-parsing all 14,332 family
  JSON files (~100s). Warm count cache carries declared `speciesCount` so
  unchanged files cost `stat()` only. All 9 invariants pass; `make check`
  completes in ~20s instead of hanging. `SP_TANYSPHYRUS_LEMNAE_FABRICIUS_1792`
  (weevil in both Brachyceridae and Curculionidae, both Wikipedia-native) is
  allow-listed in `verifyTree.py` as a genuine family-circumscription
  disagreement, not a dedupe error.

  Dedupe decisions are logged to `data/dedupe-log.jsonl` (species_id,
  winner_file, loser_file, reason, timestamp) so Macie/q-bert don't undo each
  other's moves — documented in `docs/dedupeSpeciesAcrossFamilies.md`.

### Needs a decision

- **PhyloPic icons** — see the item at the end of this file. Still open: rank,
  what the fallback glyph is for the 3,777 families with no icon, where
  attribution would surface if any BY-SA icon is used, and whether species
  silhouettes are the bigger prize than group icons.

### Plan: one traversal, then a query layer

Asked whether an object/file database would suit the tree, and the answer after
measuring is **no — but the thing underneath the question is real.** DuckDB
installs in seconds and reads the nested JSON fine via `json_tree()`, but a view
over 14,085 files costs ~50s, a flatten attempt ~3 min, and pivoting keys into
nodes OOM'd at 12.7 GiB. `verifyTree` does nine invariants in **2m21s**. The
engine is not the bottleneck; JSON parsing is, and every query re-parses 0.97 GB.

A real database is the wrong shape anyway: 1 GB, shallow, single-parent, already
versioned by git with per-family diffs, and a write pattern of "rewrite one
family file" that Postgres/Iceberg/Dolt would make slower.

What is actually costing us is **27 scripts globbing the family files and 26
hand-written traversals** (`iter_species`, `count_species`, `walk_species`,
`species_ids`, `collect`, ...). Every serious defect in Oct 2026 was two of them
disagreeing, not a missing query engine.

In this order:

1. ~~**`scripts/tree.py`** with one `iter_nodes` / `iter_species` /
   `count_species` / `species_index`~~ — **Done 2026-10-06, and it found two live
   bugs on its first run.** `verifyTree`, `resyncFamilyCounts`,
   `dedupeSpeciesAcrossFamilies`, `sanity_scan`, `parseAllNames`, `taxaserve`,
   `importSpeciesFile`, `mergeCaseVariantGenera`, `addSpeciesFileOrders`,
   `fix_fixture_nodes`, `fixMisfiledOrderFamilies` and the six `fix_*.py`
   sweepers all import it now.
   Left behind deliberately: the nine applied one-shot `enrich_*.py` /
   `expand_bird_families.py` passes keep their own `count_species`. Each ignores
   `speciesList`, which is harmless on family files — **0 of 14,084 contain one** —
   so migrating them would be churn on scripts whose work is already applied.
   Details in `scripts/tree.py` and below.
2. ~~**Run `verifyTree` + `sanity_scan` in CI on every commit.**~~ — **Done
   2026-10-06, with one caveat.** `make check` runs all three gates
   (`tree.py` selftest → `verifyTree` → `sanity_scan`) in **3m53s**, and
   `.github/workflows/verify.yml` runs the same three on push and pull_request.
   The caveat: this repo's Actions minutes are billing-locked — the same lock
   that gated `deploy.yml`'s push trigger — so **`make check` is the gate that
   actually holds** and the workflow is ready but may not run until billing
   clears. `sanity_scan` is wired in report-only: there are ~4.4M open issues by
   design, so an exit-code gate would be permanently red.
3. ~~**Then, if disk allows, a derived gitignored `species.parquet`**~~ —
   **Done 2026-10-06; the disk had already freed itself.** 2,351,752 species in
   47 MB, built in **82s**, one row per species with its full rank path
   denormalised. `make species-parquet`. Never the source of truth.

   The original DuckDB measurement was a *view*, re-parsing 0.97 GB of JSON per
   query — ~50s a time, which is why the answer was "no". Flattening once into
   columnar is the same engine in the cheaper shape, and the distinction matters:
   the queries above now run in milliseconds with no JSON in them at all.

   The rank path is read from the taxonomy document rather than parsed out of the
   file path, because the path cannot carry it: Tardigrada is
   `taxonomy/animalia/tardigrada/tardigrada/…`, where the one segment between
   kingdom and family is **both** the phylum and the family, so any positional
   reading invents an order that the tree does not have.

   **It immediately paid for itself by finding a separate problem.** Per-kingdom
   row counts agree exactly with on-disk truth in all six kingdoms — but the
   built skeletons for the five non-animalia kingdoms do not, because they are
   stale output from 2026-10-04, before the WFO and ITIS imports:

   | kingdom | on disk | skeleton (mtime) |
   |---|---|---|
   | animalia | 1,632,195 | 1,632,195 (10-05) |
   | plantae | 554,038 | 483,468 (10-04) |
   | fungi | **76,979** | **169,363 (10-04)** |
   | chromista | 84,008 | 97,256 (10-04) |
   | protozoa | 3,164 | 3,981 (10-04) |
   | archaea | 1,368 | 2,214 (10-04) |

   fungi is the sharp one: the skeleton holds **92,384 more species than the
   files do**, confirmed by a second count written from scratch. They are
   gitignored build artifacts so nothing is committed wrong, and the deployed
   portal is animalia-only so production is unaffected — but a local
   `npm run dev` that switches kingdoms is reading pre-import data.

   And the coverage question that was previously unanswerable without a
   four-minute parse:

   | kingdom | species | with description | with continents |
   |---|---|---|---|
   | animalia | 1,632,195 | 114,303 (7.0%) | 113,391 (6.9%) |
   | plantae | 554,038 | 248,197 (44.8%) | 58,652 (10.6%) |
   | chromista | 84,008 | 114 (0.1%) | 3,054 (3.6%) |
   | fungi | 76,979 | 2,030 (2.6%) | 12,285 (16.0%) |
   | archaea | 1,368 | 14 (1.0%) | **0** |

   **Foraminifera is 48,803 species at 0.0% description coverage** — the single
   largest hole in the tree, and invisible until now.
4. ~~**Free disk first.** 13 GB free on a 466 GB volume at 98% is the constraint
   that will bite next~~ — **no longer urgent; the numbers moved.** As of
   2026-10-06 the volume reports **34 GB free at 93%**, so whatever prompted the
   original warning has since been cleared. Worth revisiting before step 3, but
   it is no longer the thing standing in the way. The 14 GB is almost entirely
   gitignored build output anyway: `portal/public/data` 2.0 GB, `portal/dist`
   1.7 GB, `portal/data` 5.6 GB, `.git` 1.2 GB.

#### What writing the module turned up

The plan's premise held, and harder than the plan claimed — the disagreement was
not in the traversal but in the **join**.

**`appSlug` is not unique, and every count keyed on it was wrong.** Fungi has
**87** family directories called `incertae-sedis` (the largest holds 1,220
species) and chromista 12; animalia has two `personidae`, a 1-species
Grylloblattodea file and a 45-species gastropod one. `verifyTree` and
`resyncFamilyCounts` both built `{slug: path}` dicts, so each kept one file per
kingdom and compared every colliding node against that one file's count.

That produced the cleanest possible demonstration of the thesis, on one dataset,
at one moment:

| | said |
|---|---|
| `resyncFamilyCounts.py` | fungi understated **0** |
| `verifyTree.py` | fungi understated **27 families, 3,307 species** |

All 27 were `Incertae sedis` nodes carrying a stale scaffolding placeholder of
`speciesCount: 11` while their files held up to 1,220 — invisible because 86 of
the 87 fungi files were being skipped. Fixed by `resyncFamilyCounts --apply`
(`portal/data/taxonomy-fungi.json`, 27 values raised). Families are now resolved
by **rank path**, via `tree.resolve_family_file`, a Python mirror of the build's
`familyPath.ts`, and that join is a verified bijection: every FAMILY node in
animalia/fungi/chromista/protozoa/archaea resolves to exactly one distinct file
and every file is reached.

Two smaller ones, both from the glob rather than the walk:

- **`taxonomy/animalia/.../felidae/src/data/continents.json`** is a 169 KB
  GeoJSON continent map, not a family, and every `**/src/data/*.json` glob has
  been opening it as one. A family document is now required to be named after its
  own directory, which drops it and keeps all 14,084 real families.
- The six `fix_*.py` sweepers filtered their glob with a four-entry denylist
  (`unified-taxonomy`, `node_modules`, `portal/data`, `shared/data`) — four
  guesses about where the families are *not*. `portal/bivalvia/.../bivalvia_margaritidae.json`,
  a pre-restructure leftover, was being opened and rewritten.

**The `speciesList` claim in the original plan was wrong, and measuring said so.**
`speciesList` is a build-output shape only: **0 of 14,085 source family files**
contain one. In the built animalia order files, though, **1,516,480 of 1,630,700
species (93%)** sit inside one. So a walk that skips `speciesList` is correct on
a family file and wrong by 93% on a built order file — which is why `tree.py`
descends both and is deliberately uniform rather than source-aware.
   (.git 1.2 GB) and `portal/public/data` is 2.0 GB of built output.

## COL 26.11: follow up the 26.10 XR cross-kingdom copies

Added 2026-11-18. When COL26.11 (base and XR) is out (`checkColRelease.py`),
check how it places the 22 names in `docs/col-26.10-xr-misplacements.md`
before or while applying it:

- **The 6 open ones**, allowlisted as UNRESOLVED in
  `data/known-cross-kingdom-homonyms.json` (`3b54646`) so CI could gate:
  *Dinamoeba mirabilis*, *Isospora annthomassonae*, *Kempia longicolpites*,
  *Ophiocordyceps gotrae*, *O. yuanyangensis*, *Phialina salinarum*. If
  26.11 settles a kingdom (or other ChecklistBank datasets now reach 3:1),
  record the decision in `data/cross-kingdom-homonym-decisions.json`, remove
  the other copy and take the id out of the allowlist. The animal copies of
  *Isospora* (Tyrannidae) and the two *Ophiocordyceps* (Hepialidae) look like
  the host taken for the parent.
- **The 14 decided as COL26.10 XR misfilings.** If 26.11 still files them
  under the homonym genus, they are worth reporting to COL; the decisions
  file already stops `importTransformed.py` re-adding them.
- **New ones.** A 26.11 XR apply can add more of the same shape; verifyTree's
  cross-kingdom check is where they show up.

## Legal status from the `legal` sources

Added 2026-11-12. ChecklistBank carries a few dozen legal and regulatory
lists: EU Birds and Habitats Directive annexes, the Bern Convention
appendices, EEA/Natura 2000 and Emerald lists, EU invasive-species
regulations, NZ EPA HSNO. They are not taxonomies and were never imported
as one. Some fail the transform outright (no `col:parentID`), others name
broad or outdated groupings. They now rest at queue stage `legal`, so they
can be found again (`sourceQueue.py report`).

What they could give: a per-species legal status ("Habitats Directive Annex
IV", "Bern Convention Appendix II", "EU invasive species of Union concern"),
held next to the tree the way `iucnStatus` is, and shown in the info panel.

Open before starting:

- **Where it lives.** A sidecar keyed by species id, like `wiki-images.json`
  or `data/citations`, not a field written into every family file.
- **Matching.** Annex lists name species with their own authorship and
  sometimes genus-level or "all species of" entries; decide what counts as a
  match and what is left for review.
- **Versions.** Annexes are amended; keep the instrument and its date with
  each status, so a later amendment is a new record, not an overwrite.
- **Licences.** Most are CC0/CC BY on ChecklistBank, but check each archive
  as taken (`docs/licence-issues.md`).
- **Sources at `legal` today:** the 5 moved on 2026-11-12
  (checklistbank-314974, -314308, -2110, -2107, -2097). Another 16 tagged
  `sourceType: legal-annex` still sit at declined, parked or blocked; move
  them to `legal` when this starts.

## Book: no phylum level

The book goes kingdom selector → Part (CLASS) → Chapter (ORDER) → Family → Genus →
Species, so the PHYLUM rank is structurally absent. The graph has a `PhylumPanel`
and all 32 animalia phyla carry a description, so those 32 are visible in the
graph only.

Not a slicing bug: `portal/public/data/kingdoms/*/orders/*.json` is rooted at
ORDER, and `book-skeleton.json` is Parts (one per class) → Chapters (one per
order), so neither source contains a phylum to render.

A design call, not a defect — hence here rather than fixed. Options, roughly in
order of effort: fold phyla into the Part title/intro; make a Part per phylum and
demote classes to chapter groupings; or leave it and accept that the book is
class-first. Audited in `docs/graph-vs-book-parity.md`.

**Now partly unblocked.** Once the source tree is
`taxonomy/<kingdom>/<phylum>/<class>/<order>/<family>/` and the book emits
per-kingdom skeletons (see "Emit the book's sidecars per kingdom" below), a
Part per phylum becomes a different change than it looks today: the phylum
would already be a first-class level in both the source and the build output,
rather than something that has to be recovered. Worth revisiting the options
once both land, rather than treating this as settled.

## Backfill descriptions so the graph stops falling back to a live Wikipedia fetch

`UnifiedInfoPanel` now prefers the stored `description` over a live REST summary
at every rank that shows prose — species, subspecies, hybrid, family, breed — so
the graph and the book read the same text, and the graph no longer shows whatever
Wikipedia returns *today* while the book shows the stored copy.

The live fetch is kept as a fallback, so nothing goes blank, but that means most
of the tree still renders a network round-trip and the two surfaces can still
disagree wherever storage is empty. What is missing, counted from the built order
files across all kingdoms:

| Rank | stored / total | falls back to live |
|---|---|---|
| SPECIES | 395,061 / 1,204,338 | 809,277 |
| FAMILY | 3,860 / 8,042 | 4,182 |
| SUBSPECIES | 2 / 851 | 849 |
| GENUS | 92,967 / 93,037 | 70 |
| ORDER | 1,047 / 1,100 | 53 |
| BREED | 317 / 321 | 4 |
| HYBRID | 0 / 4 | 4 |

**Subspecies: done, and the premise was wrong.** This was listed as "a few
hundred articles, not a project". It is not: of the 851 SUBSPECIES nodes, only
**2 have an en.wikipedia article of their own** (132 are redirects, 717 have no
page at all), because Wikipedia documents subspecies inside the *species*
article rather than at the trinomial. There was nothing to fetch per subspecies.

The leverage is one level up, and that is what got done: those 851 subspecies hang
off 229 host species, of which 91 had no stored description.
`scripts/enrichSubspeciesHosts.py` filled exactly those 91 (anatidae 7,
phasianidae 36, psittacidae 48) — all 229 hosts now described, all 91 resolved,
no misses. `SubspeciesPanel` then reads the parent's stored prose through a new
memoized `findNodeByName` in `useUnifiedTree` rather than duplicating it onto
all 851 nodes, which would have put ~1.3MB of identical paragraphs into the
committed family JSONs. Verified in-browser: *Amazona aestiva aestiva* and
*Anas bahamensis galapagensis* both render portrait, habitat and prose.

Still open: **4 hybrids** (none have any text). Portraits for hybrids are absent
from `wiki-images.json`, as they are for subspecies (trinomials), so those panels
rely on the live lookup for images.

### The species long tail: measured, and mostly not Wikipedia's fault

The subspecies item above turned out to generalise. The deployed animalia tree
(383 order files, 527,631 species) had **462,950 species with no description —
87.7%**. Joining every one of them against the 19.1M-page enwiki mirror on
debbie:

| | |
|---|---|
| have a real article | 26,937 |
| are redirects that resolve | 11,592 |
| **reachable total** | **~38,500** |
| **no en.wikipedia page at all** | **421,748 (91.2%)** |

So the "run the Wikipedia pass over the long tail" plan has a hard ceiling at
about 8%. `scripts/enrichEmptySpecies.py` takes that ceiling, and what it
actually closed:

| | before | after |
|---|---|---|
| species with a description | 64,681 (12.3%) | **103,193 (19.6%)** |
| species without | 462,950 (87.7%) | 424,438 (80.4%) |

**38,512 species described** across 938 family files, in 13 minutes of fetching.
The lead is validated before it is written, which matters at this volume: a lead
that never mentions the genus is a title collision and is rejected, as is a
lead that opens "is a genus of". That check also caught a real class of trap —
`Abaraeus hamifer` redirects to `Temnosceloides hamifer` and `Abbottina
obusirostris` to `Platysmacheilus obtusirostris`. Those are **genus
reclassifications, not synonyms**, and pasting the new genus's description onto
the old node would quietly put the wrong animal in the tree.

### `portal/data/description-lookup.jsonl` — every name we looked up, including the misses

`scripts/enrichEmptySpecies.py` now writes a ledger, one JSON record per name:

```json
{"src":"enwiki","generatedAt":"...","counts":{...}}      <- header
{"n":"Abaraeus hamifer","s":"rejected","r":"collision","t":"Temnosceloides hamifer"}
{"n":"Some other name","s":"no-article"}
```

424,222 records, of which **421,749 have no en.wikipedia page at all** and
**2,473 have one but failed validation** (1,456 collision, 949 genus-page,
35 stub, 33 no-lead). Those two numbers are the whole story of the remaining
gap, and the 2,473 are a revisit list: they have a real article, so a better
validator, or a human, can cheaply recover them.

The point of the ledger is that `sourcedFrom` cannot carry this. `"none"` is
overwritten by the next successful pass (`tools/powo_enrich.py:190` turns it
into `"powo"`), and every enricher's candidate filter re-selects `none`, so
misses get retried on every run instead of being parked. The same idea, already
proven in this repo, is the `{qid: "", fetchedAt}` stub in
`shared/data/wiki-images.json` — record every name you asked about so a miss is
never re-queried. `description-gap-report*.json` does it for higher ranks via
`unresolvableIds[]`, but only for PHYLUM/CLASS/ORDER and only when run with
`--write`.

Re-running the script now skips names already in the ledger, so a future pass
over a second source does not repeat the 13 minutes for names enwiki never had.
A cold fetch is ~13 min; ~21s once the page cache is warm.

**Tried and dead: stripping authority suffixes.** 169,206 of the 421,749
`no-article` names carry one - `"Aaadonta angaurana Solem, 1976"`,
`"Aaptochiton pustulosus Hoare & Karasawa, 2008"` - and no Wikipedia title will
ever contain one, so they look like a free win. They are not. Sampled 3,000 and
looked up the bare binomial: 2 resolved, projecting to ~112 across all 169,206,
and one of those two was a *wrong* match (`Torellia vestita` resolves to
`Torellia delicata`). The suffix is a symptom of obscurity, not the cause of
the gap - the underlying taxa are simply undocumented everywhere. Worth knowing
because `stripAuthority` already exists at `shared/src/hooks/useWikiImages.ts:82`
and it is tempting to reach for it. Do not.

Note the mirror is `EnWikiPages` in Postgres on debbie, **not**
`/Volumes/WikiDump/wiki-pages.sqlite`, which holds only 208k pages and is a
subset left over from earlier runs. Anything assuming the SQLite file is the
full dump is silently under-covering.

## Enrichment: where the remaining 745,500 descriptions can and cannot come from

**Measured 2026-09-30** from the committed family JSONs (7,807 files), not from
a built tier:

| kingdom | species | described | gap | covered |
|---|---|---|---|---|
| animalia | 529,125 | 130,445 | 398,680 | 24.7% |
| plantae | 435,113 | 325,699 | 109,414 | 74.9% |
| fungi | 161,716 | 3,896 | 157,820 | **2.4%** |
| chromista | 74,044 | 214 | 73,830 | **0.3%** |
| protozoa | 3,871 | 57 | 3,814 | 1.5% |
| archaea | 1,965 | 23 | 1,942 | 1.2% |
| **total** | **1,205,834** | **460,334** | **745,500** | **38.2%** |

Where the stored text came from is the whole story:

| kingdom | sources actually used |
|---|---|
| animalia | wikipedia 102,175 · gbif 27,424 · generated 843 |
| plantae | powo 248,499 · wikipedia 63,870 · gbif 13,238 |
| fungi | wikipedia 3,896 |
| chromista | wikipedia 214 |
| archaea | wikipedia 23 |
| protozoa | wikipedia 57 |

Only plantae and animalia ever got a domain source. **Fungi, chromista, archaea
and protozoa have had exactly one enrichment pass each — Wikipedia — and it is
the worst possible source for them.** Fungal nomenclature is documented in
MycoBank and Index Fungorum, algal names in AlgaeBase and WoRMS; en.wikipedia
has articles for a few thousand of ~145,000 named fungi. The 2.4% and 0.3% are
not a backfill that ran badly, they are the ceiling.

### 346,820 species are reachable, and it is worth about 3%

`portal/data/` holds **191 GBIF class caches** — several hundred MB, including
`gbif-cache-agaricomycetes.json` at 83 MB — and every non-animalia kingdom's
classes already have one, so the mechanical side is done:

| kingdom | gap | GBIF class cache present? |
|---|---|---|
| fungi | 157,820 | yes |
| plantae | 109,414 | yes |
| chromista | 73,830 | yes |
| protozoa | 3,814 | yes |
| archaea | 1,942 | yes |
| **total** | **346,820** | |

And `portal/scripts/enrichFromGbifDescriptions.ts` needs **no code change**: its
walker recurses `taxonomy/*/*/…/src/data/*.json` and is already
kingdom-agnostic, it is idempotent (empty descriptions only), it sets
`sourcedFrom="gbif"`, and it takes `--class <name>` / `--all`. Nobody has run it
outside animalia.

So the reach is there. The yield is not — see immediately below.

```bash
cd portal
npx tsx scripts/enrichFromGbifDescriptions.ts --class agaricomycetes
# …then the other cached non-animalia classes; --all walks every family
```

Expect it to be slow and rate-limited (the script already backs off on HTTP 429
and resumes via `/tmp/gbif-desc-cache.json`).

**Measured first, because the premise was wrong. Then measured properly.**
A 20-species probe suggested 8% on fungi and 12% on chromista. A full run over
one class says otherwise:

| | count |
|---|---|
| `agaricomycetes` binomials checked | 40,278 |
| with any GBIF description at all | **151** |
| **measured yield** | **0.37%** |

The 20-species probe was off by more than 20x. It ran in 8.7 minutes, not hours
— the class cache makes key resolution ~1 call per 100 species — so this cost
almost nothing to find out, and it should have been the first thing measured
rather than the last.

The run also turned out to be a **no-op on the tree**: the 151 binomials with
text had already been enriched by an earlier run and are in `HEAD`, so
rewriting them produced byte-identical files (43 files touched, zero git diff).
Nothing was lost and nothing was gained. Which is the point — GBIF descriptions
for fungi are effectively absent, and re-running the pass will keep producing
nothing.

GBIF *matched* all 20 at confidence 99 — it knows every one of these names. It
just does not hold prose for them. GBIF's description store is built from Plazi
literature treatments, and there is very little Plazi treatment literature for
fungi or algae. At 0.37% the realistic yield across the whole 346,820 is ~1,300
species, which is 0.2% of the 745,500 gap. **Do not run this on the other
kingdoms.** The same gate is
why the pass is safe, and `fix_misattached_descriptions.py` should be run
afterwards as a check rather than assumed.

### What the specialist sources actually offer

Checked live on 2026-09-30, because the docs and the reality differ:

| source | cost | prose? | verdict |
|---|---|---|---|
| **Catalogue of Life** | free, **no key** | no — names, status, classification, synonyms | **use it**, see below |
| GBIF descriptions | free, no key | sparse outside animals (measured 8–12%) | not worth a bulk pass |
| WoRMS REST (`marinespecies.org/rest`) | free, no key | no — nomenclatural + distributions + attributes + references | good for marine name validation |
| Index Fungorum SOAP | free, no key | no — `NameSearchDs`, `NameByKeyDs`, `NamesByCurrentKey`, authors, ranks | names only |
| **EOL classic API** | free, key optional | has text, but see below | **no help for the long tail** — measured, not guessed |
| **MycoBank** | free after registration | **yes** — legacy SOAP exposed a `summary` field; modern REST at `webservices.bio-aware.com` needs a **bearer token** | the real fungal source, if the token is obtainable |
| **AlgaeBase** | **paid, €500–1000/yr** | taxonomic data | not free; key by emailing `pier.kuipers@algaebase.org` |

### EOL, measured properly

First report of this said EOL's classic API returns HTTP 520 and is unusable.
That was one sample of a transient Cloudflare error — it is up, and serves 200.
The conclusion survives, but the reason was wrong, and the real one matters more:

| species | EOL page | `dataObject` | text |
|---|---|---|---|
| `Nectria confluens` | found | **0** | 0 chars |
| `Cytospora coryli` | found | **0** | 0 chars |
| `Pseudopeziza loti` | found | **0** | 0 chars |
| `Navicula knysnensis` | found | **0** | 0 chars |
| `Pseudonitzschia heimii` | found | **0** | 0 chars |
| `Cantharellus mikemboensis` | found | **0** | 0 chars |

EOL **has a page for all six** — correct `scientificName`, taxon concept and all
— and **no content attached to any of them**.

The control matters here. `Pinus contorta`, which certainly has an en.wikipedia
article and therefore certainly has text in EOL, returns `dataObject: 0` as well.
So the empty result is not "these obscure species have no articles" — the
endpoint is returning no content objects at all:

| request variant | HTTP | top-level keys | `dataObject` |
|---|---|---|---|
| no `key` | 200 | `taxonConcept` | 0 |
| `key=` (empty) | 200 | `taxonConcept` | 0 |
| `key=garbage123` | 200 | `taxonConcept` | 0 |
| `key=<uuid-shaped>` | 200 | `taxonConcept` | 0 |

The `key` parameter is ignored in every variant, so the earlier HTTP 520 was
plainly transient rather than a missing key — the same request returns 200 with
and without `key=`. What comes back is `taxonConcept` with a `taxonConcepts`
list naming the hierarchy providers (wikipedia NO, NCBI, …) and
`richness_score: null`: identity and classification, no content.

So either the classic content endpoints have stopped serving text, or they now
require a genuinely registered key and an invalid one degrades silently to
hierarchy-only instead of erroring. EOL's own terms say "you must register with
the Site", so the second is plausible. **That cannot be settled without a key,
and it is the one thing worth re-testing if someone gets one** — it would move
EOL from "no help" to "unmeasured".

Either way: **the free sources are nomenclatural, not descriptive.**

EOL's *other* API (`EOL/publishing`, the traits service) is a different thing
entirely: Cypher over a neo4j traits graph, `/service/cypher`, `Authorization:
JWT <token>`. The token is not self-service — "an EOL administrator needs to
create a token for you, please contact hammockj AT si.edu" — the endpoint
returns 403 without one, and the doc describes it as "in its infancy" with
`/service/cypher` as the only service, written in November 2018. It returns
structured traits (body size, habitat, and so on), not prose. There is no field
in our schema for structured traits, so that is a different feature, not this
gap.

So: **the free sources are nomenclatural, not descriptive.** Getting real prose
for fungi means MycoBank (ask for a token) and for algae means paying AlgaeBase.
Both are decisions to make deliberately, not costs to discover later. Neither is
worth doing before the GBIF yield is accepted as the realistic alternative.

### MycoBank is on Zenodo, free and keyless — 84% of our fungi

The token request drafted in `docs/drafts/mycobank-token-request.md` is worth
keeping for *prose*, but not for names. EOL republishes source datasets as Zenodo
deposits, and `13321883 "MycoBank: MycoBank (671) DwCA"` (2024-08-14, 8.04 MB,
CC-BY) is the lot:

```
taxonID · acceptedNameUsageID · parentNameUsageID · scientificName
        · taxonRank · scientificNameAuthorship · taxonomicStatus
```

**436,157 fungal names, no key, no registration, no rate limit.** Against our
own undescribed species:

| | |
|---|---|
| undescribed fungal species | 157,669 |
| found in MycoBank | **132,962 (84.3%)** |
| of those, synonyms | 5,842 |
| synonym → accepted resolvable | 5,448 |

Real examples: `Karlingia lobata → karlingiomyces lobatus`,
`Neokarlingia chitinophila → rhizophlyctis chitinophila`.

**There are no descriptions in it.** It is nomenclature — authorship, status and
the synonym→accepted link. So it does not close the description gap, and a
Postgres import of it would not either. What it does buy is the same
authoritative synonym resolution COL provided, for fungi specifically and
without COL's coverage gaps (`Acanthispa` is absent from COL but MycoBank has
441k names), plus `scientificNameAuthorship`, which nothing in our tree records
today.

EOL's other useful deposits, for the record: `22129810` "All trait data"
(592 MB, `pages/traits/metadata/inferred/terms.csv` — structured), `15549295`
"AmphibiaWeb text w/traits" (4.4 MB, prose, but amphibians only), `14583614`
Wikipedia-de dump (325 MB), `4062537` Plazi Treatment RDF Archive (507 MB, 2020
— treatments are the prose GBIF already mirrors, hence 0.37%). The GBIF national
node summaries (`22823470` Sweden, 49 MB) are occurrence and measurement tables:
`measurementType` is a URI, `measurementValue` a catalogue number.

Zenodo's API caps `size` at 25 and rejects any `page>1`, so a full sweep of the
1,880 EOL records needs date slicing; sampling 2019–2026 by year and month
surfaced no fungal or algal deposit carrying prose.

### Media captions scraped into descriptions — done, `fix_thumb_captions.py`

Found while measuring what the display gate would hide. An enrichment run wrote
image markup into `description`, so the field held a caption, or a caption plus
the real lead:

```
thumb|Lycopodiella alopecuroides (L.) Cranfill.
thumb|233x233px|Entamoeba histolytica in peripheral blood
thumb|right|450px|Life-cycle of Entamoeba histolytica.
left|thumb|173x173px|Carrot infected with Meloidogyne chitwoodi
  Meloidogyne chitwoodi is a plant pathogenic root-knot nematode …
```

**1,708 species** across five kingdoms — 1,128 plantae, 538 animalia, 27 fungi,
12 chromista, 3 protozoa. Note the marker also appears as `[[Link|thumb]]` and
with inline pixel dimensions, so a `^thumb\|` match finds only a fraction of
them; and a loose `alt` pattern matches ordinary prose.

`scripts/fix_thumb_captions.py` cuts at the **last occurrence of the binomial**,
because a Wikipedia lead opens with the name and the caption usually names the
species too, so the *first* occurrence keeps the caption. Result: **468
recovered, 1,239 cleared**, in 388 family files, idempotent, 0 media markers left.
Coverage moves 460,802 → 459,563 described species: the loss is intended, because
`thumb|Leaf specimen of M.` is a caption and the honest options are prose or
nothing.

The rule clears rather than recovers whenever it is unsure, and one case forced
that. The Somali Crow mentions its binomial exactly once and only inside an
appositive:

```
thumb|Somali Crow The Somali crow, or dwarf raven (Corvus edithae), is approximately the size…
```

Cutting at the last occurrence yields `Corvus edithae), is approximately the size…`
— mid-parenthetical. Both existing guards passed it, because it does contain "is"
and does start with a capital. Counting brackets at the cut point is what catches
it, and requiring the tail to end in terminal punctuation catches the rest. That
moved 59 species from "recovered" to "cleared", which is the correct direction.

Verified ID-agnostically with a multiset of `(name, description)` pairs, because
the first check keyed on `id` and reported three phantom edits: the touched files
contain species appearing twice under the same id, so ID-keyed comparison matched
copies against each other.

### Duplicate genus nodes — done, `merge_duplicate_genera.py`

The caption fix's notes claimed "25 duplicate species names" left over. That
figure was wrong on both count and diagnosis, and finding the real defect took
four attempts because every obvious way of counting is wrong:

- Matching species by **name** finds 0 — the copies have identical names, so
  they are indistinguishable that way.
- Matching by **id**, then grouping by parent *name*, reports 292 "true
  duplicates" concentrated in `lamnidae.json`. False: two different genera can
  share a name. `lamnidae` has 12 distinctly-named genera and no duplicate
  species at all.
- Grouping by parent *id* is also wrong — genus ids derive from names, so a
  `Phyllocardium` in plantae collides with one in animalia.
- Comparing by **position in the tree** is right: **301 ids appear at more than
  one position**, 258 of them in different files. Tracing one down —
  `LOPHOTIS_RUFICRISTA` at `Otididae[6] > Lophotis[0]` *and* `Otididae[8] >
  Lophotis[0]` — showed the actual defect: **12 families list the same genus
  twice.** 22 redundant genus nodes, 66 redundant species nodes.

Why it needed a new script: **14 of the 20 duplicate genus pairs are not
identical**, they hold different subsets. Ploceus is listed twice with 57 and 60
species and no overlap in the smaller, so `fix_duplicates.py` — keep first,
discard the rest — **would delete 27 real species**: 19 in Ploceus alone, plus
Tylas, four Erinaceidae genera and Galbula. That script is still in the repo and
reads like a safe utility, so its docstring now carries the warning up top.

`merge_duplicate_genera.py` unions by species id instead: the richest copy becomes
the base, anything only another copy holds is appended in the list that copy used,
and where two copies of one species disagree the longer description wins with its
`sourcedFrom`. Applied: 12 families, 22 genera removed, 66 redundant species
nodes gone, **27 species rescued**. Distinct species ids are unchanged; the family
tree loses 38 nodes because copies are gone, not taxa.

The per-file invariant is **set** equality of species ids, not a count. Summing
copies and comparing to the union fails immediately and wrongly — two identical
copies of a 3-species genus sum to 6 while the union is legitimately 3 — and that
miscount is what made the first run claim Ploceidae had grown 118 → 137.

### Cross-genus duplicates — done, `fix_genus_split_duplicates.py`

The note above said 263 species sit under two genera. **That was wrong.** It
counted ids at more than one *position*, which after the duplicate-genus merge is
mostly the same genus appearing in both `children` and `speciesList`. The real
count of cross-genus duplicates is **6**:

| species | keep in | remove from | Catalogue of Life |
|---|---|---|---|
| `Aphelocoma coerulescens` | Aphelocoma | Corvus | accepted as *Aphelocoma coerulescens* (Bosc, 1798) |
| `Aphelocoma insularis` | Aphelocoma | Corvus | accepted as *Aphelocoma insularis* Henshaw, 1886 |
| `Cyanocorax mystacalis` | Cyanocorax | Corvus | accepted as *Cyanocorax mystacalis* (de Sparre, 1866) |
| `Cyanocorax orcinus` | Cyanocorax | Corvus | accepted as ***Orcinus*** Fitzinger, 1860 |
| `Galbalcyrhynchus purusianus` | Galbalcyrhynchus | Galbula | accepted as *Galbalcyrhynchus purusianus* Goeldi, 1897 |
| `Stactolaema olivacea` | Stactolaema | Smilorbis | accepted as *Stactolaema olivacea* (Shelley, 1885) |

Cyanocorax, Aphelocoma and Galbalcyrhynchus were split out of the genera these
species were still also listed under, so each appeared twice, in two genera, with
neither copy marked as a synonym.

**Genus-level status is the wrong question.** COL reports *both* genera in every
pair as accepted, correctly — they are distinct real taxa. The lookup has to be
per species.

One loose end deliberately left: COL has moved *Cyanocorax orcinus* again, to
***Orcinus*** Fitzinger, 1860. We carry neither genus, so this pass drops the
stale *Corvus* copy and leaves the accepted name alone. Following COL to
*Orcinus* means adding a genus, which is a taxonomy decision rather than a
cleanup. Same for the 7 cross-kingdom id collisions noted in the description
ledger.

Verified: 0 species lost, 0 ids still duplicated, no description shortened.

Two bugs in the script itself, both silent — it exited 0 and printed a confident
count. The description upgrade could not run inside the genus visit, because the
survivor is in a *different* genus and out of scope there, so the in-place merge
never fired and lost a description: *Cyanocorax orcinus* had 45 characters under
Cyanocorax and 46 under Corvus. And the second pass that replaced it re-read the
file *after* pruning, so the dropped text was already gone. It has to capture the
description at drop time. Both were caught only because the expected description
length was checked afterwards rather than trusting the exit code.

### Cross-kingdom id collisions — NOT a bug. Do not "fix" these.

Last of the duplicate family, and the one that looks like a bug but is not.
**7 species ids appear in two kingdoms.** Investigated; the answer is that they
are binomial **homonyms** — genuinely different taxa that happen to share a
name — and the id is derived from the binomial, so the two records get the same
id string.

| id | animalia / chromista | fungi / plantae |
|---|---|---|
| `ALFARIA_MINUTA` | Formicidae > Alfaria (1 species) | Stachybotryaceae > Alfaria (**18**) |
| `CLAVULINA_FLORIDANA` | Valvulinidae > Clavulina (60) | Hydnaceae > Clavulina (**99**) |
| `CLAVULINA_RUGOSA` | Valvulinidae > Clavulina (60) | Hydnaceae > Clavulina (**99**) |
| `DIPLODERMA_POLYGONATUM` | Agamidae > Diploderma | Diplocystidiaceae > Diploderma (2) |
| `GRAPHIUM_SARPEDON` | Papilionidae > Graphium | Microascaceae > Graphium (**76**) |
| `HEXAGONIA_BICOLOR` | Carabidae > Hexagonia | Polyporaceae > Hexagonia (**46**) |
| `SP_PHYLLOCARDIUM_COMPLANATUM` | Cardiidae > Phyllocardium | Dunaliellaceae > Phyllocardium (1) |

The right-hand genera are **populated** — 18, 99, 76, 46 species — so those
copies are ordinary members of a real genus, not intrusions. And "one species"
proves nothing on the other side either: Formicidae has 545 genera and many are
singletons (*Alfaria* is a real monotypic ant genus), and algal families have
singleton genera routinely. `Clavulina rugosa` is a hydnoid fungus *and* a
foraminifer, both real.

**Deleting either copy would remove a real species.** So: no data change. Ids are
derived from binomials, and binomials are not unique across kingdoms — that is a
property of the scheme, not a defect in the tree.

Where it actually bites is tooling. Any script that merges across kingdoms by id
conflates them; that is how this was found. Audited the committed scripts:
`merge_duplicate_genera.py` keys by genus name within one family file,
`fix_thumb_captions.py` and `fix_fixture_nodes.py` work per file, and
`validateNamesWithCol.py` indexes by `(path, index)`. **None of them merge by id
globally**, so nothing committed is currently wrong. The conflation was in
throwaway analysis. Any future whole-tree script should key on
`(kingdom, id)`.

One item flagged, not fixed: `Phyllocardium complanatum` sits in
**Dunaliellaceae** (Chlorophyta, Volvocales) — a heart-cockle bivalve inside a
green-alga family. That placement looks like a source artifact rather than a
homonym, since there is no reason for an alga and a bivalve to share the genus.
I could not confirm it against COL: the `/dataset/3LR/taxon/{id}` endpoint
returned `rank` and `kingdom` as null for every genus I tried (Phyllocardium,
Alfaria, Dunaliella alike), so my parsing of that response is wrong and I am not
going to assert a verdict I could not verify. Worth a look against GBIF or the
original Dunaliellaceae source.

### Phyllocardium in Dunaliellaceae — needs one external check

`SP_PHYLLOCARDIUM_COMPLANATUM` sits in **Dunaliellaceae** (Chlorophyta,
Volvocales) — a heart-cockle bivalve inside a green-alga family. The other six
cross-kingdom cases are homonyms; this one has no such excuse, because there is
no reason for an alga and a bivalve to share the genus.

Could not confirm against COL: `/dataset/3LR/taxon/{id}` returns `rank` and
`kingdom` as null for every genus tried (Phyllocardium, Alfaria and Dunaliella
alike), so my parsing of that response is wrong and I am not going to assert a
verdict I could not verify. Worth one lookup against GBIF, or against whatever
source the Dunaliellaceae family file was built from. Then either move the
species to Cardiidae or drop it — but not both copies.

### User-facing problem reports — a "report a problem" button

Nothing today captures what a reader sees. If a species name is wrong, a chapter
renders empty, or a panel shows nonsense, the only route is the user noticing
and telling us some other way.

**The design point that matters: free text alone is nearly useless.** A report
becomes actionable from the context, not the prose — which kingdom, which node by
id *and* name, which rank, the URL with its params, the app version, what the
user was looking at. So the control belongs where that context already exists (the
info panel, the book spread), not in a generic corner, and it should be a
*prefilled draft* the user edits rather than an empty box.

Transport, and why not the obvious options:

- **GitHub Issues API** — needs a token in the browser, which is not acceptable,
  and issues are public and trivially spammable.
- **Sentry or similar** — this is the wrong tool for *this*. Exception trackers
  capture our crashes and stack traces; they cannot capture "this name is
  wrong". It is a different signal and worth having separately — automatic
  exception capture on the portal is a smaller, easier win than this item and
  could be done first.
- **A tiny service in the existing compose** — the shape of `wikiserved`, which
  already solves exactly this problem for Wikipedia summaries: a container on
  `gcloud-vm_default` that answers HTTP, sitting next to Postgres. Reports land
  in a table, which gives moderation, dedup and querying. **This is the
  recommendation.**

Route: `Caddyfile` already proxies all of `/systema-naturae/*` to nginx, so no
Caddy change is needed — one `location` in `nginx.conf` with `proxy_pass`, the
same mechanism as the wikiserved note above, including the Docker-DNS caveat (a
`resolver 127.0.0.11 valid=10s;` plus a variable in `proxy_pass`, or a
`wikiserved` restart 502s until nginx is reloaded).

Shape of a row:

    id, created_at, kingdom, node_id, node_name, rank, url, app_version,
    category, user_text, client_id_hash, status

`status` for moderation, `client_id_hash` rather than an IP, and deliberately no
free-form payload — not the node's description, not the tree, nothing that grows
with the request.

Open questions that are yours, not mine:

1. **Public or authenticated?** Public means anyone can submit; the
   `status` column plus rate limiting is the mitigation, but it is a decision.
2. **Does it notify?** A Gitea issue or a mail drop on first report makes it
   visible; without that it is a table nobody reads.
3. **Retention.** User-submitted text is user data. Decide a deletion policy
   before the first report lands, not after.

Do this **before** the behavioural-analytics item below: it is the same
collector, the same event envelope and the same ingest path, and it is by far
the smallest useful producer of events.

### Behavioural analytics — decide the schema now, the transport later

Asked about Kafka specifically. The honest answer is that Kafka is a choice
about the **sink**, not the front end, and at this project's volume it is
enormous over-provisioning.

**The browser cannot talk to Kafka.** Whatever happens, there is an HTTP hop in
front of it. So Kafka sits behind a collector you have to build regardless, and
the only question it answers is what that collector writes to.

Against it, honestly stated: a self-hosted portal sees hundreds to low thousands
of events a day, not millions. A single-node KRaft broker is 1–2 GB of RAM and a
JVM, plus a schema registry if you want schemas, plus real operational
knowledge — to carry a trickle. Postgres is already on that box with 38 GB of
Wikipedia in it and would carry this without noticing.

**The argument for it, taken seriously:** "behaviour analysis at large". If that
means training models on interaction sequences — order-of-navigation, dwell,
search-then-abandon — then a durable, ordered, replayable log genuinely is the
right substrate, and Kafka stops being absurd. Replay is the thing a relational
table is bad at and an event log is built for: re-derive a session's state
without re-ingesting, and fan out to several consumers independently.

So the recommendation is the same lesson as the data-tier work: **get the shape
right, defer the expensive machinery.** Define the envelope now, emit over plain
HTTP, and make the sink swappable.

    {
      "event_id":     "uuid, client-generated, for dedup",
      "schema":       1,
      "ts":           "ISO-8601, client clock, plus server receive time",
      "session_id":   "uuid, sessionStorage lifetime",
      "client_id":    "random id, cookie-less, hashed server-side",
      "kingdom":      "animalia | plantae | ...",
      "node_id":      "GENUS_SPECIES, the same id the tree uses",
      "node_name":    "denormalised, so the event survives a rebuild",
      "action":       "view | search | focus_family | open_book | expand_genus | report",
      "props":        { "source": "search", "query": "Felis catus" },
      "app_version":  "the built commit, so an event is traceable to a build"
    }

`app_version` and the denormalised `node_name` are what make this worth having:
the 2026-09-30 session rebuilt the tree several times, and any event recorded
against a node id that has since been renamed or re-parented becomes
uninterpretable without them.

With that envelope in place, moving the sink to Kafka later is a change to the
collector alone. Nothing upstream of it moves.

**A constraint worth naming:** this is a `.se` domain collecting behaviour data
about identifiable visitors. Whatever the technical design, that needs a privacy
notice and a lawful basis, and the two are much easier to add before there is a
year of events in a table than after. The problem reports item above is
identically constrained.

### There is no sanity scanner — the check that guarded 4057 issues cannot be re-run

`portal/data/sanity-issues.json` holds the results of a kingdom-wide scan from
2026-06-21: **4,057 issues across 66 families**, and `sanity-queue.json` is now
`[]` because they were all fixed. `CLAUDE.md` documents the workflow as if it
were runnable.

It is not. Commit `71fd8e01f` added **only the two JSON files** — no script has
ever existed at `scripts/*sanity*` or `portal/scripts/*sanity*`, and nothing in
the repo produces `sanity-queue.json`. So the check that caught 1,750
`UNKNOWN_CONTINENT`, 962 `SHORT_DESCRIPTION`, 651 `MISSING_SUBSPECIES_COUNT`,
330 `MISSING_CONTINENTS`, 292 `MISSING_COMMON_NAME`, 56 `MISSING_LINEAGE`,
13 `DUPLICATE_SPECIES` and 3 `EMPTY_GENUS` cannot be re-run against a tree that
has changed a great deal since.

That matters now more than it did in June. Since then, in one session: 317
descriptions added, 1,239 cleared as captions, 22 duplicate genera merged, 27
species rescued from a lossy merge, 7 fixture nodes removed, 6 split copies
resolved, 468 captions recovered. None of it has been through a sanity pass,
because there is no way to run one.

The issue vocabulary is recoverable from the JSON and small — nine check names,
each with a one-line detail. Recreating the scanner is a few hundred lines, not a
rewrite. Worth doing before the next import, so the queue means something again.

Note what it would *not* have caught: none of today's eight findings were in that
vocabulary. `UNKNOWN_CONTINENT` and friends are field-completeness checks; the
problems found today were structural — a genus listed twice, fixture nodes, a
genus split applied halfway. If the scanner comes back, it needs checks for
duplicate genus names within a family, species ids at more than one position, and
synthetic-looking names.

### Phyllocardium in Dunaliellaceae — needs one external check

`SP_PHYLLOCARDIUM_COMPLANATUM` sits in **Dunaliellaceae** (Chlorophyta,
Volvocales) — a heart-cockle bivalve inside a green-alga family. The other six
cross-kingdom cases are homonyms; this one has no such excuse, because there is
no reason for an alga and a bivalve to share the genus.

Could not confirm against COL: `/dataset/3LR/taxon/{id}` returns `rank` and
`kingdom` as null for every genus tried (Phyllocardium, Alfaria and Dunaliella
alike), so my parsing of that response is wrong and I am not going to assert a
verdict I could not verify. Worth one lookup against GBIF, or against whatever
source the Dunaliellaceae family file was built from. Then either move the
species to Cardiidae or drop it — but not both copies.

### The one genuinely valuable free source: Catalogue of Life

COL aggregates Index Fungorum, AlgaeBase and other specialist checklists under
one keyless API (`api.checklistbank.org`, dataset `3LR` for the current release,
`COL{year}` for the permanent annual). It carries no prose — but it carries
`status: accepted | synonym` per name, which is exactly what the collision
problem needs, authoritatively and for all six kingdoms at once:

| name | COL status |
|---|---|
| `Abaraeus hamifer` | **synonym** |
| `Temnosceloides hamifer` | **accepted** |
| `Acanthodes lateralis` | **accepted** |
| `Acanthispa lateralis` | **accepted** |
| `Cytospora coryli` | accepted |

The rule needs no graph traversal and no epithet matching: for a candidate pair
(A = our name, B = the Wikipedia redirect target), **A synonym + B accepted means
same taxon, accept it; A accepted + B accepted means two distinct names, reject
it.**

Run complete over all 1,456 cases — `docs/reports/name-attribution-col.md`:

| verdict | count | meaning |
|---|---|---|
| `safe` | **352** | ours is a COL synonym, target accepted — the description may be applied |
| `distinct` | **80** | both names accepted in COL — genuinely different taxa, correctly rejected |
| `unknown` | 1,024 | COL has no usable answer — left alone |

The epithet heuristic proposed 409 safe. COL confirms **352** of them and rejects
some of the rest as distinct, so it is doing real work rather than
reproducing the guess. The `unknown` bucket is 70% and that is mostly COL's own
coverage: `Acanthispa` is not in COL at all, and one ledger target is a
vernacular name ("Khanka spiny bitterling"), so those cases need a human or the
acceptedId link. Erring toward `unknown` is the right default here — the failure
this replaces pasted a beetle description onto a fish.

Not yet applied: `validateNamesWithCol.py --apply` is deliberately unwired, so
the 352 are a reviewed list rather than a silent edit.

And it settles the open question from the section below, which the epithet
heuristic got wrong. `Acanthodes lateralis` and `Acanthispa lateralis` are
*both* accepted — a fish genus and a beetle genus — so epithet matching would
have pasted a beetle description onto a fish. COL rejects it for free.

### A smaller, fully safe win: 409 reclassified species

The 1,456 `collision` rejections in `description-lookup.jsonl` were species whose
Wikipedia lead never mentions our genus. 694 of those are redirect targets that
share our **species epithet** while differing in genus — under ICZN a change of
generic assignment does not change the species, so the target's text is about
the same animal. Splitting those 694 against our own taxonomy:

| | count | disposition |
|---|---|---|
| both genera in our tree, **same ORDER** | **409** | safe to accept |
| both genera in our tree, cross ORDER | 3 | genuine homonyms, keep rejected |
| target genus absent from our tree | 282 | needs an external genus check |

The 3 cross-order cases are exactly the trap: `Duplicaria nadinae →
Terebra nadinae` is a fungus matched against a gastropod, and the two genera
even swap back (`Terebra duplicata → Duplicaria duplicata`). Note the 282 are
**not** safe by default — `Acanthodes lateralis → Acanthispa lateralis` is a
fish genus pointed at a beetle genus, and it is only catchable because the
target is missing from our 91,728-genus index. Do not widen the rule to
"epithet matches".

409 out of 745,500 is 0.05%, so this is a tidy-up, not a lever. The GBIF pass
above is the lever.

### Not worth doing

- **More Wikipedia work on the animalia long tail.** Already at its ceiling —
  421,749 of the undescribed have no en.wikipedia page at all (91.2%). More
  passes over the same 8% is done.
- **Stripping authority suffixes to widen name lookups.** Tried and measured:
  3,000 sampled, 2 resolved, one of them a *wrong* match. The suffix is a
  symptom of obscurity. Do not reach for `stripAuthority`.

## Emit the book's sidecars per kingdom, like the graph already does

The graph view reads per kingdom — `data/kingdoms/<k>/unified-taxonomy-skeleton.json`
plus `data/kingdoms/<k>/orders/<ORDER>.json`. The book reads one cross-kingdom
`data/book/book-skeleton.json` (3.4 MB) plus `extensions-<k>/`. The split is
arbitrary: `experiments/book-view/scripts/extractSlice.ts` **already** iterates a
`KINGDOM_DIRS` map and reads each kingdom's `order-manifest.json`, then collapses
the result into a single skeleton. The input side is partitioned; only the output
is monolithic.

And the file is almost entirely partitionable. It is `{parts: [...]}`, one part
per class — 255 of them, each already carrying its own `kingdom` field:

```json
{"title":"Part I — Mammalia","kingdom":"Animalia","className":"Mammalia",
 "description":"...","collage":"...","chapters":[
   {"title":"Chapter 1 — Carnivora","orderFile":"CARNIVORA","families":[...]}]}
```

A chapter is a *pointer* — `orderFile`, `families`, `title`. No species prose is
in this file; the book fetches the order files. So it is a table of contents, and
it groups cleanly by kingdom: Animalia 75 parts, Fungi 51, Plantae 43, Chromista
33, Archaea 30, Protozoa 23.

**Target shape**, matching the graph and the source tree:

```
book/index.json                        kingdom sequence, tiny
book/kingdoms/<kingdom>/skeleton.json  that kingdom's parts and chapters
```

The reading order survives the split because it is already explicit in each
part's title — `"Part I — Mammalia"` — so the Part I/II/III numbering does not
need to be reconstructed; `index.json` only has to carry the kingdom sequence
(`Animalia, Plantae, Fungi, Chromista, Protozoa, Archaea`, which today is the
hardcoded order of the `KINGDOMS` map in `extractSlice.ts` and should become
data rather than a literal).

Do this **after** the `taxonomy/<kingdom>/…` restructure and as its own commit,
not folded in — it is a runtime-facing change and the restructure should stay
independently revertable. Together they make the source tree, the graph output
and the book output all keyed by kingdom, which is the property the 258
top-level directories were missing.

## Serve Wikipedia lookups from debbie instead of en.wikipedia.org

Every node without a stored description currently costs a live REST call, which
is the rate limit and the graph/book disagreement waiting to happen. The
enwiki wikitext is *already* mirrored in Postgres on debbie (19M mainspace rows,
38 GB), so a small HTTP lookup service in front of it — the same shape as the
existing `scripts/dbserved.ts` — would cover it, following redirects so
`Pekin` → `American Pekin` the way the breed resolver needs.

**Built, deployed, and wired into local development.** `wikiserved` runs in the
deploy compose (`services/wikiserved/README.md`), reachable on the
LAN/Tailscale at `debbie:9881`, and the dev server takes Wikipedia summaries
from it via `VITE_WIKI_SUMMARY_BASE` in `portal/.env.local`.

Not used by deployed builds. **Corrected 2026-09-30:** this previously said the
primary deployment is GitHub Pages "where it is unreachable". That is not the
live site — the primary deployment is the Docker image behind Caddy at
`/systema-naturae/` (see `docs/deploy-debbie.md`); GitHub Pages is a separate
workflow. The corrected reading, which points opposite ways on two axes:

- `wikiserved` and `systema-naturae` are services in the **same compose file**
  on debbie, so anything server-side on that network reaches it at
  `http://wikiserved:9881` today. Reachability was never the problem.
- The deployed portal is static nginx serving prebuilt files. It makes no
  server-side Wikipedia calls at runtime, so there is no server-side consumer to
  repoint. The consumer that needs the mirror is the **browser**, which cannot
  resolve a compose service name.

So browser-side use needs a route — a Caddy one, or an `nginx.conf`
`proxy_pass` location — and still needs a decision about public exposure. Note
the mirror is a 2026-06-01 snapshot, so the browser would get older text than
the live API: a rate-limit win, not a freshness one.

Remaining: point the batch enrichment scripts at it (§ below), and if the
tree's hover portraits are ever wanted from the mirror, extract the infobox
image from wikitext.

What is left:

- Point the batch enrichment scripts at it. Measured cold on that box it does
  ~17 keys/s (0.26 s for one key, 12.4 s for 200, ~0 s for anything already
  served), so a full 809k-species backfill over HTTP would be ~13 hours — fine
  for incremental passes, too slow for the initial one, which should keep
  hitting Postgres directly.
- The remaining backfill is measured and bounded, not open-ended, and recorded
  per name in `portal/data/description-lookup.jsonl`: 421,749 species have no
  en.wikipedia page and need GBIF/iNaturalist/EOL rather than this mirror;
  2,473 have a page but failed validation and are a revisit list. The 4 hybrids
  are still open.
- If the browser should ever use it: `useWikipediaSummary` plus the three direct
  fetches in `shared/src/components/FamilyTree.tsx` (the real volume — it fires
  on node hover) and `EponymModal`'s `action=query` all need to move behind one
  base-URL-configurable helper, *and* that needs a Caddy route and a decision
  about public exposure. Note the mirror is a 2026-06-01 snapshot, so the browser
  would get older text than the live API — a rate-limit win, not a freshness one.

Plan, including why running MediaWiki for enwiki is the wrong answer on that box
and why svwiki is the one case where it is not:
`docs/wiki-on-debbie-plan.md`.

## Folded in from `docs/backlog.md` (2026-07-03; file deleted 2026-09-29)

`docs/backlog.md` was a second, parallel roadmap, last touched 3 July. Most of
it was superseded, but these items were still open and were tracked nowhere
else, so they are preserved here rather than lost with the file.

### Book: per-family chunks

- Split the order chunks into per-family files for finer-grained lazy loading,
  and teach the manifest/loader to resolve family chunks. **Measured
  2026-09-29, and not recommended as written:** the book already lazy-loads per
  chapter, and per-family would take Coleoptera from 55.1 MB to 15.8 MB — but
  Hymenoptera only 13.1 → 12 MB, because Formicidae is 74% of that order. It
  also needs a new structure tier (the nav tier cannot back it: `navProjection`
  deletes `speciesList`, so it carries no species names), lands in
  `shared/src/book/` that the standalone app consumes by symlink, and adds
  ~63 MB to the shipped payload. Related: *Emit the book's sidecars per kingdom*
  above, which is about sidecars rather than chunk granularity.
  See `docs/data-tiers.md`.

### Data

- Wikipedia enrichment: batch the biggest zero/near-zero coverage classes first
  — Gastropoda, Bivalvia, Annelida, Bryozoa, Porifera, Platyhelminthes,
  Nematoda.
- Wikipedia enrichment: make a pass resumable per class, so long runs can
  stop/start without losing progress.
- Wikipedia enrichment: keep empty or weak extracts out of
  `sourcedFrom=wikipedia` and surface only real descriptions. Partly overtaken —
  the mis-attached-text work on 2026-09-29 cleared 73 records and re-attributed
  18, and `fix_redirect_descriptions.py` clears 913.
- Micro-phyla scaffolding: manual taxonomy treatment for Gastrotricha,
  Phoronida, Priapulida, Loricifera, Gnathostomulida, Entoprocta, Onychophora,
  Xenacoelomorpha.
- Micro-phyla validation: verify how each manual phylum should appear in
  `taxonomy.json`, the gap reports, and the UI tree.

### UI polish

- Bookmarks and anchor links — deep linking per section in the Book view.
- Book view: scroll to and open the relevant section on a search match.
- Pulsing search matches — replace the 10% opacity dimming with a glow.
- Tooltip: fade hover thumbnails in after load instead of popping them, keeping
  the caption visible and avoiding layout shift.
- Improve genus-centering zoom — refine the zoom level when centring on genus
  nodes.
- Wheel of Nature: tick audio while spinning; cache the last winner per session
  to avoid immediate repeats.
### Phylum icons from PhyloPic, not from ChecklistBank

The icons ChecklistBank shows after "Biota" on a dataset page are **PhyloPic
silhouettes** — `images.phylopic.org/images/<uuid>/thumbnail/64x64.png`, one per
group in COL's classification, in a nested order (prokaryotes → bacteria,
archaea; eukaryotes → plants, fungi, animals → arthropods → insects →
coleoptera, diptera, lepidoptera… → molluscs → chordates). Investigated
2026-10-05; `scripts/phylopicIcons.py` fetched the metadata for 32 of the 33
into `data/phylopic-icons.json`.

**The source is the reusable part, not ChecklistBank's selection.** Their labels
are COL's dashboard buckets and twelve of the 33 are not taxon names at all
(`otherfungi`, `pseudofungi`, `otherinsects`, `othermolluscs`, `otheranimals`,
`prokaryotes`, `eukaryotes`). Their `alt` text also does not describe the image:
the one labelled `prokaryotes` is a **Fusobacteriales** silhouette, `plants` is
**Fagales**, `animals` is **Forcipulatida**, `chordates` is **Salmoninae**,
`otheranimals` is **Lumbricina**. Each is a representative render of its bucket,
which is fine for iconography and means the UUID is real provenance rather than
decoration — but it means reusing their set means reusing COL's grouping.

**Licensing is better than feared and lumpy.** 27 of 32 are **CC0** with no
obligation at all. The other five are CC BY-SA — and they are the prominent ones:
`prokaryotes`, `eukaryotes`, `angiosperms`, `animals` (BY-SA 3.0) and `diptera`
(BY-SA 4.0). So attribution and share-alike would attach to exactly the icons
used most. Worth noting PhyloPic licence URLs end in `/`, which made a first pass
report all 33 as unlicensed.

**Their set covers 89.4% of our animalia species, but only as a fallback
chain.** Mapping `arthropods`→Arthropoda, `molluscs`→Mollusca,
`chordates`→Chordata plus the seven named insect orders, 1,502,301 of 1,680,561
animalia species (6,824 of 10,601 families) sit under a covered group. But only
**3 of our 33 phyla** get a real icon; the other 30 all collapse into
`otheranimals`, which is an earthworm. Any honest use needs a stated fallback
rather than pretending the set is a taxonomy.

**The better path is to source per-phylum from PhyloPic directly.**
`api.phylopic.org/autocomplete` returns an **exact node for all 33 of our
animalia phyla**, so a real one-per-phylum set is available rather than 3 real
icons and a catch-all — which is what makes this worth doing rather than
skipping.

Decide before starting:
- **Rank.** Phylum is the obvious one (33 animalia alone, and there is no
  kingdom-level gain since our kingdoms are already visually distinct). Orders
  are the open question: 721 of them, and PhyloPic covers a useful minority.
- **Where the fallback shows.** A family with no icon still needs *something*;
  whether that is a neutral glyph, the parent phylum's icon dimmed, or nothing.
- **Whether to reuse ChecklistBank's exact 32** (five BY-SA, and their grouping)
  or take PhyloPic per-phylum (CC0 for nearly all, our grouping) — the latter is
  better on both axes and the 89.4% coverage figure is then only a floor.
- **Attribution surface**, if any BY-SA icon is used at all.
- **Species silhouettes**, not just group ones: PhyloPic's real strength. Our
  graph already has images per node for a large share of species, so this may be
  a better image *source* than an icon set, and that is a bigger prize than the
  icons.
- Stop tracking 5 derived/stray files in git and strip them from history: `portal/data/species_id_map.parquet` (63.7MB, same category as already-gitignored `species.parquet`), `portal/data/mycobank-species.jsonl` (59.2MB, derived from MBList.xlsx), `portal/data/description-lookup-gbif.jsonl` (30.4MB) and `description-lookup.jsonl` (25.4MB) (enrichment caches), and `portal/profiles/full-run.trace.json.json.gz` (8.8MB, a stray one-off profiling trace from 2026-07-03). Same treatment as sanity-queue.json/MBList.xlsx just stripped on 2026-10-10: gitignore + git-filter-repo + force-push. Also watch `portal/data/gbif-cache-aves.json` (94.7MB) and `gbif-cache-mammalia.json` (96.2MB) — within 6MB of GitHub's 100MB hard limit already.
- Normalize `sourceIds` value shapes in the tree: the same source stores a bare string, a string array, or a bare number depending on the species (e.g. `gbif` is sometimes `"gbif": "2436351"`, sometimes a bare number — 21,111 times across animalia; `col`/`itis`/`wikidata` are usually arrays, `checklistbank`/`worms` are usually bare strings). Found via a full scan of 11,181 animalia family files while building `services/importwrite`'s ID-based species identity matching (`identity.go`). Not a blocker — the matcher already tolerates all three shapes — but one consistent shape per source would simplify every future `sourceIds` consumer. Out of scope: FAMILY-level `sourceIds.gbif` is a legitimately different shape (a dict of kingdom/phylum/class/order/family-level GBIF keys), untouched by this.
- Add a field to the sources manifest (`scripts/sourcesManifest.py` / `docs/data-sources.md`) recording which importer/shape handles each registered source, so picking a process for a triaged dataset is a lookup instead of a fresh decision. Not a single `source -> importer` mapping, though: ChecklistBank alone already has two unrelated shapes in active use — the live `nameusage/search` REST API (`services/importwrite`'s `fetchFromChecklistBank.ts`, good for a targeted single-family fetch) and bulk ColDP/DwC-A archive export (a zip of TSV tables — `Taxon.tsv`, `Name.tsv`, `Synonym.tsv`, `VernacularName.tsv`, etc. — processed by `scripts/coldp.py` + `scripts/importColStage2.py`, which is the established path for importing a whole new dataset and still writes family files directly, not through importwrite). The field needs to capture which shape, not just "checklistbank" as if that were one thing.
- Investigate whether nomenclatural-register datasets (no classification/hierarchy data, just names + authorship + publication + synonymy) have any use in this project. Found via Index Nominum Algarum (ChecklistBank 2003): ~200k algae names with rich authorship/publication-year/basionym/synonym-of data in `name.tsv` + `name-rel.tsv`, but zero family/genus/order columns anywhere in the archive — confirmed by inspecting every file, not importable as a taxonomy via `colChecklist.py`/`coldp.py` since there's no hierarchy to place species into. As of this audit, INA/2003 is the sole remaining zero-taxa archive on the whole 148-archive shelf (54592, the other one, turned out to be the fixable `scripts/txtree.py` case, not a data gap).

  **2026-10-18: measured, not applied.** The named use case — authority backfill by matching scientific name, the pattern `backfillSourceIds.py --source archive` is *for* — turned out not to exist: `--source archive` validated its `--archive` argument and then ran against an index that nothing ever populated, so every species reported "unmatched" regardless of what was passed. Fixed (`load_archive_index()`, reads a zip's `name.tsv`/`taxon.tsv` generically by column name rather than DwC-A's exact `taxonID`/`scientificName`, since INA's own header is `ID`/`scientificName` with no `taxon.*` table at all). Ran dry (`--source archive --archive .../checklistbank-2003/archive.zip --authority ina`): **63,632 of our species matched an INA name across 804 family files** — the backfill is real and substantial, not a reach. But the collision report that's a trustworthy duplicate signal for GBIF (same usageKey = same taxon, authority-issued) is not one here: of 3,365 INA keys landing on more than one of our species, the clean example checked by hand (`Myrmecia pyriformis`, ina key 598203) is a green-alga genus and an ant genus independently sharing one name across botanical and zoological nomenclature, not a tree defect — INA has no kingdom concept (it's algae-only) and the matcher compares bare names tree-wide with none either, so a cross-kingdom homonym collides exactly like a real duplicate would. Applying this for real should restrict matching to plantae/chromista (where algae actually live) before trusting the collision list for anything; not done here, since this pass was measurement only, matching this repo's existing convention of recording what a source offers before touching the tree. `--source archive` itself is now real infrastructure for any other DwC-A/ColDP-shaped archive too, not INA-specific.
- Audit for WoRMS-sourced species whose `name`/`authorship`/`lineage` fields still carry literal, unstripped quote characters (e.g. `"Bryocatus serripes"` stored verbatim with the quotes, authorship `"(Kuschel, 1964)"`) — an older CSV-quoting bug, predating the 2026-10-19 WTaxa run, that `normalizeName()` happens to see through for identity matching (so a later import correctly merges into these nodes) but that still displays wrong in the tree. Found via `taxonomy/animalia/arthropoda/insecta/coleoptera/brachyceridae/src/data/brachyceridae.json`'s `Bryocatus serripes` and `curculionidae`'s `Palirhoeus eatoni`, both carrying a `urn:lsid:marinespecies.org` sourceId — likely one of the six WoRMS archives `244a64039c` partially addressed ("Unquote quoted TSV fields"), not fully. Scope unknown — could be a handful or could be systemic to the same WoRMS batch; needs its own scan, not a two-node patch.
- Audit the tree for existing cross-dataset `sourceIds.checklistbank` id collisions predating the 2026-10-19 dataset-scoping fix (`scripts/importColChecklist.py`'s `source_key`) — every ChecklistBank-sourced import before that fix (including this session's own turbellaria import, checklistbank-1193) tagged species with a bare `{"checklistbank": "<id>"}`, and that id is only unique within its own dataset. The fix stops new collisions; it does not find species that were already silently merged into the wrong node by an old one. A full scan would need to walk every species carrying a bare `checklistbank` sourceIds value, group by id, and check whether any two entries in one group trace back to different source datasets (not derivable from the tag alone post-merge — would need cross-referencing each import's own sidecar/log history, or treating any bare-`checklistbank`-keyed node with multiple disagreeing authorship/lineage hints as suspect).
- `taxonomy/plantae/tracheophyta/magnoliopsida/asterales/asteraceae/src/data/asteraceae.json` is now 53.23MB, past GitHub's 50MB recommended-maximum warning (pushed fine — still under the 100MB hard cap, 2026-10-19 after the WCVP/Wikispecies round). Worth deciding whether any single-family file growing this large should move to Git LFS before one actually crosses 100MB and a push starts failing outright, rather than reacting to it then.
- **47 animalia orders have no CLASS ancestor** in `taxonomy.json` — all bony fish (`ORD_PERCIFORMES`, `ORD_ACIPENSERIFORMES`, `ORD_SILURIFORMES`, `ORD_BERYCIFORMES`, `ORD_ELOPIFORMES`, `ORD_ANGUILLIFORMES`, `ORD_AULOPIFORMES`, `ORD_OPHIDIIFORMES`, `ORD_SCORPAENIFORMES`, `ORD_GONORYNCHIFORMES`, and more), almost certainly Actinopterygii. Found 2026-10-23 when `experiments/book-view/scripts/extractSlice.ts`'s `buildKingdomParts()` crashed on `classSlug[0].toUpperCase()` for the resulting empty `classSlug` in `portal/public/data/kingdoms/animalia/order-manifest.json`. Patched defensively (falls back to one grouped "Unclassified" Part instead of crashing) rather than assigning the real class, so the book still lumps all 47 orders into a single ungrouped Part — the proper fix is giving each order its class in `taxonomy.json`, not done here.
- **356 animalia families sit directly under `KINGDOM`** with no `PHYLUM`/`CLASS`/`ORDER` ancestor at all (e.g. `Aceridae`, confirmed in `taxonomy.json`'s own tree, not just the filesystem) — found 2026-10-23 while auditing `docs/INDEX.md`. 270 are empty shells, 86 carry 579 real species, traced to a GBIF-backbone scaffolding pass (`4f4fc5a8be2`, "Scaffold pending families from GBIF backbone"). Same pattern already tracked above for the 2026-10-21 Fungi (1,091)/Plantae (105)/Chromista (6) shells "sit directly under kingdom Fungi, which is not where mycology would place them" — that entry didn't count Animalia. `portal/scripts/lib/familyPath.ts`'s `[loc.slug]` fallback resolves these by design, so it's not a path-resolution bug — just an unclassified-placement backlog, now bigger than previously recorded.
- **A family data file's actual write isn't atomic** (whatever `importSpeciesFile.merge_family()`/its caller in `importColChecklist.py`'s per-family loop does — writes straight to `<slug>.json`, not a `.tmp`-then-`os.replace()` like `colChecklist.py`'s own cache write does since 2026-10-23). Found the hard way: a `checklistbank-2011` re-import ran unusually long overnight (101min vs its usual 5-16min, cause not diagnosed — `py-spy` needed sudo, unavailable unsupervised) and got killed mid-write; `roccellaceae.json` came back truncated at `"checklistbank-2029": ` (valid JSON up to line 36,066, then end-of-file) — recovered via `git checkout` since nothing new was actually pending for it this run, but a family with a genuine new species staged at the moment of a kill wouldn't have that safety net. Every other family file this run touched survived fine (confirmed via a full JSON-parse sweep of all 446 modified files), so this is narrowly about the exact file being written at the moment of an interruption, not a systemic corruption risk — but still worth the same `.tmp`+rename treatment the cache write got.
- Check if there are Wikidata QIDs in our local Wikipedia DB (`wiki-pages.sqlite` / `shared/data/wiki-images.json` pipeline) that we don't yet hold as species in the tree — another potential discovery source, same shape as the 2026-10-24 archive-mining/source-survey session (repurposing IRMNG/ZooBank/AFD/INA for homonym triage; re-running GloBIS/CoL China/World Scarabaeidae DB against the live tree).
- **Verify the tree's higher classification down to order against COL and ALF.** For every FAMILY node in `taxonomy.json` and the `taxonomy-<kingdom>` files, compare its order/class/phylum/kingdom chain with COL 2026 and ALF 2019 (checklistbank-294066: Ruggiero for ITIS, the family-level continuation of COL's 2015 management hierarchy, so not fully independent of COL). Report families placed under a different order or class than either says, families neither knows, and orders/classes we hold that neither recognises; where COL and ALF disagree, use the group's expert database as tie-breaker. Measure first; decisions per family are the user's. Would also cover the two items above (47 orders with no CLASS, 356 families directly under KINGDOM). ALF additionally gives a cited placement for families refused at import (the pending-family store), so those could be scaffolded from a source.
- **Genus-based placement when a source's family label is not ours.** Imports refuse a species whose source family we don't hold, but the refusals are mostly labels, not missing families. Measured on COL China (312616), 3,455 refusals: 2,050 under names that are no family in COL or ALF (old concepts like Hispidae/Eumolpidae, now Chrysomelidae subfamilies; misspellings like Coscinodiscaeae), 929 under families we hold in another kingdom (dinoflagellates/ciliates COL China files in Protozoa, we in Chromista), 260 under subfamily names (Colubrinae), 118 under COL family synonyms (Gryllacridae -> Gryllacrididae); only 99 point to accepted families we lack. Fallback to consider: when the species' genus sits in exactly one of our families (in one kingdom), place it there, and record the source's family label as an alias. Measure on the pending-family store across all sources before building; applies to every importer, not just COL China.
- **Authorship as its own maintenance track.** Today an authorship is whatever the first importing source wrote, and copies disagree on formatting ("Boiss." / "Boissier", "and" / "&", initials after the surname), on content (year off by one, a missing combination author), and sometimes carry junk (6,692 literal "NULL", cleared 2026-10-31; 771+ ids still end `_NULL`). Pieces now exist: `taxamatch.same_authorship` (88% of differing pairs recognised as one author), `authorNames.py` with 76,699 Wikidata authors (IPNI/ZooBank/P835 ids), and COL releases as a reference (note COL's monthly DwCA writes authorship inside scientificName). Scope to decide: which authority's authorship wins per group (COL vs the group database vs IPNI/Index Fungorum standard forms), whether to store a normalised form or an author id alongside the string, how to refresh when a source corrects one (COL26.10 carried 8,932 spelling/rank corrections), and the `_NULL` id cleanup. Measure first.
- Hosting: ship the app and the data separately (Render static site for the app, a data bucket with free egress for releases, current.json pointer, formatVersion check, Debbie as mirror). Plan saved in docs/hosting-plan.md; open questions there (account/plan, R2 vs Render object storage, domain).
- **Sub-ranks** (subgenus as a species field, subspecies/varieties/forms as nodes from COL, subfamily/tribe as genus fields) and the **quoted WoRMS names** cleanup (49,083 nodes). Plan in docs/sub-ranks-plan.md.
- **q-bert bacteria/viruses**: ~6,500 named species left across ENA/OTT/COL/Wikidata/mixed checklists, LPSN on the nomenclatural track, and decisions on 168k GTDB placeholders and ~4,400 'uncultured'/'Candidatus' nodes. Plan in docs/qbert-bacteria-viruses-plan.md.
- **Wikipedia enrichment v2**: QID index (Debbie EnWikiPages/EnWikiPagesQid + Wikidata Species), extract on Debbie, apply fill-only via applyEnrichment; ~150k species gain article text, ~45k a common name. Plan in docs/wiki-enrichment-v2-plan.md.
- **Authors track**: people as a new kind of source (transform -> people.jsonl + links.jsonl, import -> data/authors/ registry + authorIds on species). First source Wikidata Species (56k people, 1.04M links). Plan in docs/authors-track-plan.md.
- **Portal feature: mark legally protected species.** Show which species appear in legal annex lists (Bern Convention appendices I–III, EU Habitats/Birds Directive annexes, Emerald Network). In the source queue these are the entries tagged `sourceType: legal-annex` (`sourceQueue.py tag`, 2026-11-02), parked or declined as species sources because they are protection lists, not inventories. They could still feed a sidecar like `wiki-images.json`'s `iucnStatus` (species → list + appendix/annex), shown in `UnifiedInfoPanel` and perhaps as a highlight toggle in `OptionsPanel`.
- **16 documented-but-unresolved cases** (2026-11-02), allowlisted so CI can gate: 8 cross-kingdom "homonyms" marked UNRESOLVED in `data/known-cross-kingdom-homonyms.json` (no record in GBIF, WoRMS or ChecklistBank outside Wikidata Species, e.g. *Anisochaeta macleayi*, *Haematozoon falciparum*; or one dataset each side, *Prionostemma unguiculatum*), and 8 authority-id collisions in `data/known-authority-collisions.json` (6 tied 'conflict' family pairs such as Ceratoppiidae/Peloppiidae, plus *Deladenus obesus*, whose WoRMS family matches neither copy). Revisit each when a source covers it; `verifyTree` notes any that resolve on their own.
