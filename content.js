//This will vary
const TARGET_SELECTOR = 'a.recommend-aplus-auto-log';


const STORAGE_KEY = "ics_checked_items";
const PROCESSED_ATTR = "data-ics-processed";
const ID_ATTR = "data-ics-id";

// Simple stable hash of an item's text, used as its identity across re-renders
function hashText(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return "ics_" + Math.abs(hash) + "_" + str.length;
}

function extractItemData(el) {
  return {
    text: el.innerText.trim().replace(/\s+/g, " ").slice(0, 500),
    html: el.innerHTML.slice(0, 2000),
    url: location.href,
    scrapedAt: new Date().toISOString(),
  };
}

async function getStoredItems() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return result[STORAGE_KEY] || {};
}

async function setStoredItem(id, data) {
  const items = await getStoredItems();
  items[id] = data;
  await chrome.storage.local.set({ [STORAGE_KEY]: items });
}

async function removeStoredItem(id) {
  const items = await getStoredItems();
  delete items[id];
  await chrome.storage.local.set({ [STORAGE_KEY]: items });
}

async function onCheckboxChange(el, id, checkbox) {
  el.classList.toggle("ics-item-checked", checkbox.checked);
  if (checkbox.checked) {
    await setStoredItem(id, extractItemData(el));
  } else {
    await removeStoredItem(id);
  }
}

async function injectCheckbox(el) {
  if (el.getAttribute(PROCESSED_ATTR) === "true") return;
  el.setAttribute(PROCESSED_ATTR, "true");

  const id = hashText(el.innerText.trim());
  el.setAttribute(ID_ATTR, id);

  // Ensure we can position the checkbox relative to the item
  const computedPosition = window.getComputedStyle(el).position;
  if (computedPosition === "static") {
    el.style.position = "relative";
  }

  const wrapper = document.createElement("span");
  wrapper.className = "ics-checkbox-wrapper";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "ics-checkbox";

  const stored = await getStoredItems();
  if (stored[id]) {
    checkbox.checked = true;
    el.classList.add("ics-item-checked");
  }

  checkbox.addEventListener("click", (e) => e.stopPropagation());
  checkbox.addEventListener("change", () => onCheckboxChange(el, id, checkbox));

  wrapper.appendChild(checkbox);
  el.insertBefore(wrapper, el.firstChild);
}

function scanForItems() {
  document.querySelectorAll(TARGET_SELECTOR).forEach(injectCheckbox);
}

// Initial scan
scanForItems();

const observer = new MutationObserver(() => {
  scanForItems();
});
observer.observe(document.documentElement, { childList: true, subtree: true });
