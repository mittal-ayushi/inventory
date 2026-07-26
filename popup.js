const STORAGE_KEY = "ics_checked_items";
const SELECTOR_KEY = "ics_target_selector"
const MAX_TEXT = 50;
const MIN_REPEAT = 3;

document.getElementById("deepScrape").addEventListener("click", () => {
    window.location.href = "deepscrape.html";
});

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

// Simplification of HTML from simplify.js file 
function extractSkeleton(maxText, minRepeat) {
  const SKIP_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "SVG",
    "NOSCRIPT",
    "LINK",
    "META",
    "TEMPLATE",
  ]);

  function label(el) {
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    if (el.classList.length) s += "." + [...el.classList].join(".");
    return s;
  }

  function sig(el) {
    return `${el.tagName}|${[...el.classList].sort().join(".")}`;
  }

  function shortText(el, maxLen) {
    let text = "";
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += " " + node.textContent.trim();
      }
    }
    text = text.replace(/\s+/g, " ").trim();
    if (text.length > maxLen) {
      text = text.slice(0, maxLen).trimEnd() + "…";
    }
    return text;
  }

  const out = [];

  function walk(node, depth) {
    const children = [...node.children].filter(
      (c) => !SKIP_TAGS.has(c.tagName)
    );

    let i = 0;
    while (i < children.length) {
      const child = children[i];
      const signature = sig(child);

      let j = i + 1;
      while (j < children.length && sig(children[j]) === signature) j++;

      const runLen = j - i;
      const indent = "  ".repeat(depth);

      if (runLen >= minRepeat) {
        const txt = shortText(child, maxText);
        let line = indent + label(child);
        if (txt) line += `  "${txt}"`;
        line += `   [x${runLen} similar siblings]`;
        out.push(line);
        walk(child, depth + 1);
      } else {
        for (let k = i; k < j; k++) {
          const c = children[k];
          const txt = shortText(c, maxText);
          let line = indent + label(c);
          if (txt) line += `  "${txt}"`;
          out.push(line);
          walk(c, depth + 1);
        }
      }

      i = j;
    }
  }

  walk(document.body, 0);
  return out.join("\n");
}

// extracting the exact string needed in content.js
function extractselector(code) {
  const match = code.match(/TARGET_SELECTOR\s*=\s*["']([^"']+)["']/);
  return match ? match[1] : null;
}

const runBtn = document.getElementById("run");
const status = document.getElementById("status");

runBtn.addEventListener("click", async () => {
  status.textContent = "Scanning...";

  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractSkeleton,
      args: [MAX_TEXT, MIN_REPEAT],
    });

    status.textContent = `Scanning Done. Retrieving a selector...`;
    const response = await chrome.runtime.sendMessage({
      type: "GET_SELECTOR",
      skeleton: result,
    });

    if (!response.ok) {
      throw new Error(response.error);
    }

    const selector = extractselector(response.code);
    if (!selector) {
      throw new Error("Could not get a selector from the AI's response.");
    }
    await chrome.storage.local.set({ [SELECTOR_KEY]: selector });

    status.textContent = `Done.`;
  } catch (err) {
    console.error(err);
    status.textContent = "Error: " + err.message;
  }
});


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

document.getElementById("selectAll").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  await chrome.tabs.sendMessage(tab.id,{type : "ICS_SELECT_ALL"});
  render();
});
document.getElementById("deepScrape").addEventListener("click", () => {
    window.location.href = "deepScrape.html";
});

// I dont know how to make download image workk
render();
