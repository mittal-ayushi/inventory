document.getElementById("back").addEventListener("click", () => {
  window.location.href = "popup.html";
});

const STORAGE_KEY = "ics_checked_items";

async function getStoredItems() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return result[STORAGE_KEY] || {};
}

async function render() {
  const items = await getStoredItems();
  const entries = Object.entries(items);
  const withLinks = entries.filter(([, d]) => d.link).length;

  document.getElementById("count").textContent =
    `${entries.length} items checked (${withLinks} have a link to visit)`;

  const list = document.getElementById("list");
  list.innerHTML = "";
  entries.forEach(([id, data]) => {
    const li = document.createElement("li");

    const textSpan = document.createElement("span");
    textSpan.textContent = data.text ? data.text.slice(0, 80) : "(no text)";

    const statusSpan = document.createElement("span");
    statusSpan.className = "ics-item-status";

    const hasBeenScraped = Boolean(
      data.images || data.files || data.videos || data.description || data.reviews
    );

    let statusText;
    if (hasBeenScraped) {
      statusText = "Scraped";
    } else if (data.link) {
      statusText = "🔗 Ready";
    } else {
      statusText = "No link found";
    }
    statusSpan.textContent = statusText;

    li.appendChild(textSpan);
    li.appendChild(statusSpan);
    list.appendChild(li);
  });

  return items;
}

function getSelectedFields() {
  return {
    images: document.getElementById("images").checked,
    files: document.getElementById("files").checked,
    videos: document.getElementById("videos").checked,
    description: document.getElementById("descripton").checked,
    reviews: document.getElementById("reviews").checked,
  };
}

function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true });
}

function toCsv(items, fields) {
  const headers = ["id", "text", "url", "link", "scrapedAt"];
  if (fields.images) headers.push("images");
  if (fields.files) headers.push("files");
  if (fields.videos) headers.push("videos");
  if (fields.description) headers.push("description");
  if (fields.reviews) headers.push("reviews");

  const rows = [headers];
  for (const [id, data] of Object.entries(items)) {
    const row = [id, data.text || "", data.url || "", data.link || "", data.scrapedAt || ""];
    if (fields.images) row.push((data.images || []).join(" | "));
    if (fields.files) row.push((data.files || []).join(" | "));
    if (fields.videos) row.push((data.videos || []).join(" | "));
    if (fields.description) row.push(data.description || "");
    if (fields.reviews) row.push((data.reviews || []).join(" | "));
    rows.push(row);
  }

  return rows
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n");
}

function extractSkeletonForDetailPage(maxText, minRepeat) {
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "SVG", "NOSCRIPT", "LINK", "META", "TEMPLATE"]);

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
      if (node.nodeType === Node.TEXT_NODE) text += " " + node.textContent.trim();
    }
    text = text.replace(/\s+/g, " ").trim();
    if (text.length > maxLen) text = text.slice(0, maxLen).trimEnd() + "…";
    return text;
  }

  const out = [];
  function walk(node, depth) {
    const children = [...node.children].filter((c) => !SKIP_TAGS.has(c.tagName));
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

function parseDetailSelectorsResponse(code) {
  let cleaned = code.trim().replace(/^```(json)?/i, "").replace(/```$/, "").trim();
  try {
    const parsed = JSON.parse(cleaned);
    return {
      container: parsed.container || null,
      gallery: parsed.gallery || null,
      description: parsed.description || null,
      reviews: parsed.reviews || null,
    };
  } catch (err) {
    console.error("Could not parse selectors from AI");
    return { container: null, gallery: null, description: null, reviews: null };
  }
}

async function getDetailSelectorsForTab(tabId) {
  const [{ result: skeleton }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: extractSkeletonForDetailPage,
    args: [50, 3],
  });

  const response = await chrome.runtime.sendMessage({
    type: "GET_DETAIL_SELECTORS",
    skeleton,
  });

  if (!response || !response.ok) {
    console.error("GET_DETAIL_SELECTORS failed:", response && response.error);
    return { container: null, gallery: null, description: null, reviews: null };
  }

  return parseDetailSelectorsResponse(response.code);
}


function deepScrapeDetailPage(fields, selectors) {
  function absUrl(src) {
    try {
      return new URL(src, location.href).href;
    } catch {
      return src;
    }
  }
  function dedupe(arr) {
    return [...new Set(arr)];
  }
  function safeQuery(root, selector) {
    if (!selector) return null;
    try {
      return root.querySelector(selector);
    } catch {
      return null;
    }
  }
  function safeQueryAll(root, selector) {
    if (!selector) return [];
    try {
      return [...root.querySelectorAll(selector)];
    } catch {
      return [];
    }
  }
  const container = safeQuery(document, selectors && selectors.container) || document;

  const data = {};

  if (fields.images) {
    const galleryRoot = safeQuery(container, selectors && selectors.gallery);
    const imgSource = galleryRoot ? [galleryRoot] : [container];
    let images = [];
    for (const root of imgSource) {
      images.push(
        ...[...root.querySelectorAll("img")].map((img) => img.currentSrc || img.src).filter(Boolean)
      );
    }
    if (!images.length && container !== document) {
      images = [...document.querySelectorAll("img")].map((img) => img.currentSrc || img.src).filter(Boolean);
    }
    data.images = dedupe(images.map(absUrl)).slice(0, 30);
  }

  if (fields.files) {
    data.files = dedupe(
      safeQueryAll(container, "a[href]")
        .map((a) => a.href)
        .filter((href) => /\.(pdf|pptx)(\?|#|$)/i.test(href))
        .map(absUrl)
    );
  }

  if (fields.videos) {
    const direct = safeQueryAll(container, "video, video source")
      .map((v) => v.src || v.currentSrc)
      .filter(Boolean);
    const embedded = safeQueryAll(container, "iframe[src]")
      .map((f) => f.src)
      .filter((src) => /youtube|vimeo|wistia|player/i.test(src));
    data.videos = dedupe([...direct, ...embedded].map(absUrl));
  }

  if (fields.description) {
    let descEl =
      safeQuery(container, selectors && selectors.description) ||
      container.querySelector('[class*="description" i], [id*="description" i], [class*="product-detail" i]');
    if (!descEl) {
      const candidates = [...container.querySelectorAll("p, div, section")].filter(
        (el) => el.children.length === 0 && el.innerText && el.innerText.trim().length > 40
      );
      candidates.sort((a, b) => b.innerText.length - a.innerText.length);
      descEl = candidates[0];
    }
    data.description = descEl
      ? descEl.innerText.trim().replace(/\s+/g, " ").slice(0, 1500)
      : "";
  }

  if (fields.reviews) {
    let reviewEls = safeQueryAll(container, selectors && selectors.reviews);
    if (!reviewEls.length) {
      reviewEls = safeQueryAll(container, '[class*="review" i], [class*="rating" i]');
    }
    data.reviews = reviewEls
      .map((r) => r.innerText.trim().replace(/\s+/g, " "))
      .filter(Boolean)
      .slice(0, 30);
  }

  return data;
}
async function fetchImageAsJpegBlob(url, quality = 0.92) { //converting all imgs to jpeg
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Fetch failed (${res.status}) for ${url}`);
  const srcBlob = await res.blob();
  const bitmap = await createImageBitmap(srcBlob);

  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);

  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Canvas encoding failed for " + url))),
      "image/jpeg",
      quality
    );
  });
}

function sanitizeForFilename(str) {
  return String(str).replace(/[^a-z0-9_-]/gi, "_").slice(0, 60);
}

async function convertAndDownloadImages(id, imageUrls, onProgress) {
  let saved = 0;
  for (let i = 0; i < imageUrls.length; i++) {
    const url = imageUrls[i];
    try {
      const jpegBlob = await fetchImageAsJpegBlob(url);
      const objectUrl = URL.createObjectURL(jpegBlob);
      const filename = `deep-scrape-images/${sanitizeForFilename(id)}_${i + 1}.jpg`;

      await chrome.downloads.download({ url: objectUrl, filename, saveAs: false });
      saved++;
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
    } catch (err) {
      console.error("Image conversion/download failed for", url, err);
    }
    if (onProgress) onProgress(i + 1, imageUrls.length, saved);
  }
  return saved;
}

function openTabAndExtract(url, fields, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    chrome.tabs.create({ url, active: false }, (tab) => {
      if (chrome.runtime.lastError || !tab) {
        reject(new Error(chrome.runtime.lastError?.message || "Failed to open tab"));
        return;
      }
      const tabId = tab.id;
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        chrome.tabs.onUpdated.removeListener(listener);
        chrome.tabs.remove(tabId).catch(() => {});
        reject(new Error("Timed out loading " + url));
      }, timeoutMs);

      function listener(updatedTabId, changeInfo) {
        if (updatedTabId !== tabId || changeInfo.status !== "complete") return;
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);

        (async () => {
          try {
            const selectors = await getDetailSelectorsForTab(tabId);
            const [{ result }] = await chrome.scripting.executeScript({
              target: { tabId },
              func: deepScrapeDetailPage,
              args: [fields, selectors],
            });
            chrome.tabs.remove(tabId).catch(() => {});
            resolve(result);
          } catch (err) {
            chrome.tabs.remove(tabId).catch(() => {});
            reject(err);
          }
        })();
      }

      chrome.tabs.onUpdated.addListener(listener);
    });
  });
}

document.getElementById("run").addEventListener("click", async () => {
  const status = document.getElementById("status");
  status.textContent = "Scanning...";

  const fields = getSelectedFields();

  if (!Object.values(fields).some(Boolean)) {
    status.textContent = "Select at least one field to scrape.";
    return;
  }

  const stored = await getStoredItems();
  const entries = Object.entries(stored).filter(([, data]) => data.link);

  if (!entries.length) {
    status.textContent =
      "None of your checked items have a stored link.";
    return;
  }

  let done = 0;
  let failed = 0;

  for (const [id, data] of entries) {
    status.textContent = `Visiting ${done + failed + 1}/${entries.length}: ${data.link} (asking AI for page regions...)`;
    try {
      const extra = await openTabAndExtract(data.link, fields);
      stored[id] = { ...stored[id], ...extra };
      await chrome.storage.local.set({ [STORAGE_KEY]: stored });

      if (fields.images && extra.images && extra.images.length) {
        await convertAndDownloadImages(id, extra.images, (n, total, saved) => {
          status.textContent = `Item ${done + failed + 1}/${entries.length} — converting image ${n}/${total} to JPEG (${saved} saved)`;
        });
      }

      done++;
    } catch (err) {
      console.error("Deep scrape failed for", data.link, err);
      failed++;
    }
  }

  status.textContent = `Done. Deep scraped ${done} item(s)${failed ? `, ${failed} failed` : ""}.`;
  render();
});

document.getElementById("exportCsv").addEventListener("click", async () => {
  const items = await render();
  const fields = getSelectedFields();
  download("deep-scraped-items.csv", toCsv(items, fields), "text/csv");
});

render();