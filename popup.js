const STORAGE_KEY = "ics_checked_items";

function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true });
}

function toCsv(items) {
  const rows = [["id", "text", "url", "scrapedAt"]];
  for (const [id, data] of Object.entries(items)) {
    rows.push([id, data.text, data.url, data.scrapedAt]);
  }
  return rows
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n");
}

async function render() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const items = result[STORAGE_KEY] || {};
  const entries = Object.entries(items);

  document.getElementById("count").textContent = `${entries.length} items checked`;

  const list = document.getElementById("list");
  list.innerHTML = "";
  entries.forEach(([id, data]) => {
    const li = document.createElement("li");
    li.textContent = data.text.slice(0, 80) || "(no text)";
    list.appendChild(li);
  });

  return items;
}

document.getElementById("exportJson").addEventListener("click", async () => {
  const items = await render();
  download("checked-items.json", JSON.stringify(items, null, 2), "application/json");
});

document.getElementById("exportCsv").addEventListener("click", async () => {
  const items = await render();
  download("checked-items.csv", toCsv(items), "text/csv");
});

document.getElementById("clearAll").addEventListener("click", async () => {
  await chrome.storage.local.set({ [STORAGE_KEY]: {} });
  render();
});

render();
