// Synthetic test fixtures only; never imported by the application.
export function archiveTestFixture() {
  const categories = Array.from(
    { length: 5 },
    (_, i) => `Test column ${i + 1}`,
  );
  return {
    categories,
    columns: [...categories],
    records: Array.from({ length: 40 }, (_, i) => ({
      id: `X-${String(i + 1).padStart(3, "0")}`,
      title: `Test archive ${i + 1}`,
      en: "Test model",
      department: "Test platform",
      category: categories[Math.floor(i / 8)],
      date: "2000-01-01",
      lead: "Test author",
      clearance: "WEB",
      abstract: "Synthetic text for archive layout and validation checks.",
      findings: ["Synthetic test record"],
      source: `https://example.test/archives/${i + 1}`,
    })),
  };
}

export function browserArchiveTestFixture() {
  const dataset = archiveTestFixture();
  const models = [
    "DS-FV-0831",
    "CLAUDE-SONNET-5.5",
    "GPT-ASTRA",
    "QWEN3.8-MAX",
    "GROK-4",
    "GLM-5.4",
  ];
  dataset.records.forEach((record, i) => {
    record.en = models[i % models.length];
    record.cover = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#cfc5b2"/><text x="240" y="200" font-size="48">TEST</text></svg>')}`;
  });
  dataset.modelVotes = models.map((name) => ({
    id: name.toLowerCase(),
    name,
    votes: 1,
    score: 4,
    works: 1,
  }));
  return dataset;
}

export async function installBrowserTestData(page) {
  await page.addInitScript((dataset) => {
    window.__DEEPDEMOS_DATA__ = dataset;
  }, browserArchiveTestFixture());
}
