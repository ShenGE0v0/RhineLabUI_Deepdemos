import { loadContent } from "./archive-content.mjs";

await loadContent();
console.log(
  "Verified data-free repository content; local test exports stay in .local-test-data/.",
);
