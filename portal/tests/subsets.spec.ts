import { test, expect } from "@playwright/test";

// Curated subsets (docs/curated-subsets.md): ?subset=<slug> swaps the kingdom
// tree for the pruned, cross-kingdom subset view. Needs `npm run build:subsets`
// to have written portal/public/data/subsets/.

test("subset view shows the pruned tree, members and their sources", async ({ page }) => {
  await page.goto("/animalia.html?subset=alto-da-figueira");
  await expect(page.getByTestId("subset-title")).toHaveText("RPPN Alto da Figueira");
  await expect(page.getByTestId("subset-member")).toHaveCount(11);
  await expect(page.getByTestId("subset-member").filter({ hasText: "Purpureocillium atlanticum" })).toContainText("type locality");
  // Every member links back into its kingdom's tree.
  const fig = page.getByTestId("subset-member").filter({ hasText: "Ficus cestrifolia" });
  await expect(fig.getByRole("link", { name: /Open in plantae tree/ })).toHaveAttribute(
    "href", /plantae\.html\?family=moraceae&node=SP_FICUS_CESTRIFOLIA_SCHOTT_EX_SPRENG_/,
  );
  await expect(page.getByTestId("subset-tree").locator("svg")).toBeVisible();
});

test("nested subset links to its parent", async ({ page }) => {
  await page.goto("/animalia.html?subset=alto-da-figueira-fig-tree");
  await expect(page.getByTestId("subset-member")).toHaveCount(2);
  await page.getByRole("link", { name: "RPPN Alto da Figueira" }).click();
  await expect(page.getByTestId("subset-title")).toHaveText("RPPN Alto da Figueira");
});

test("unknown subset fails visibly", async ({ page }) => {
  await page.goto("/animalia.html?subset=no-such-subset");
  await expect(page.getByTestId("subset-error")).toBeVisible();
});
