# Curated subsets

Added 2026-12-20. A **curated subset** is a hand-made, sourced list of taxa
that belong together for a reason outside taxonomy: one reserve, one tree, the
species in a radio interview. The portal draws it as the tree **pruned to those
taxa and their ancestors**, across kingdoms, with the evidence for each member
beside it.

    portal/animalia.html?subset=alto-da-figueira

It adds no taxonomy. A subset can only point at nodes that already exist, and
every pointer cites a source. That is what keeps it inside the
"no LLM-generated content" rule (CLAUDE.md): a subset is a list of statements
of the form "taxon X belongs here because source Y says so", and each one can be
checked.

## Files

| Path | What | Commit kind |
|---|---|---|
| `curated/subsets/<slug>.json` | The subset, written by hand | code (hand-written, like `international-days.json`) |
| `portal/scripts/buildSubsets.ts` (+ `.sh`) | Validates and resolves every member | code |
| `portal/public/data/subsets/<slug>.json`, `index.json` | Build output | generated, gitignored |
| `portal/src/components/SubsetView.tsx` | The pruned view | code |
| `portal/tests/subsets.spec.ts` | Playwright | code |

`npm run build:subsets` runs on its own. `dev`, `build` and `build:all` run it
after the tree build, so the Docker image ships the subsets.

## The subset file

```jsonc
{
  "slug": "alto-da-figueira",            // must equal the file name
  "title": "RPPN Alto da Figueira",       // a name, not prose
  "parent": "…", "children": ["…"],       // optional nesting; both ends must exist
  "place": {"name": "…", "lat": -22.375, "lon": -42.829, "coordinateSource": "<source id>"},
  "description": [{"quote": "…", "source": "<source id>"}],   // quotes only
  "sources": [{"id": "…", "doi": "…" | "url": "…", "citation": "…"}],
  "members": [{
    "name": "Purpureocillium atlanticum",  // bare binomial
    "family": "Ophiocordycipitaceae",      // where to look; required
    "nodeId": "…",                          // optional: pin one of several same-named nodes
    "relation": "type-locality",            // focal-tree | host | type-locality | described-from | recorded
    "source": "<source id>",                // required
    "locator": "Holotype FLOR 73173 …",     // page, specimen, timestamp
    "locality": "RPPN Alto da Figueira",    // say so when a source is vaguer than the subset
    "note": "…"
  }],
  "unresolved": [{"label": "…", "count": null, "status": "unpublished", "source": "<source id>"}]
}
```

**The description is quoted, never written.** A subset's text is either a quote
from one of its sources or nothing. A paraphrase would be new content with no
source, which is exactly what the project refuses.

**`unresolved`** is for things a source reports that cannot be nodes: DNA-only
OTUs, an unpublished count, a claim made on air. They are shown, with their
source, under "Not (yet) in the tree", and never as tree nodes.

## Resolution: exact and loud

`buildSubsets.ts` finds the member's family through the kingdom skeletons
(`kingdom-config.json` inputs) and `lib/familyPath.ts`. It then requires
**exactly one** node in that family file with the member's name. Authorities
are allowed both in `name` and in `authorship`. Any of the following fails the
build and nothing is written:

- an unknown family;
- zero or several matches;
- a source id that does not exist, or a source with neither url nor doi;
- a description or unresolved entry citing an unknown source;
- a relation outside the list;
- a dangling parent or child.

A multiple match prints the candidate ids so the curator can pin one with
`nodeId`, after looking. The first subset hit this immediately: Moraceae holds
three *Ficus cestrifolia* nodes (see BACKLOG).

`SN_TAXONOMY_ROOT` points the build at another checkout's `taxonomy/`. A sparse
worktree without the 28k family files builds against the live tree, read-only.

## Not done yet

- **Highlight mode:** the subset's members lit up in the full kingdom tree. The
  pruned view came first because a dozen members vanish among the full kingdom's
  families.
- **Discovery:** nothing in the portal links to a subset yet. You need the URL.
  An entry in the ⓘ menu or the options panel listing `index.json` is the obvious
  next step.
- **Places:** `place` carries coordinates but nothing draws them. HabitatMap
  works per continent, not per point.
