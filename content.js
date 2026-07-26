//This will vary
// const TARGET_SELECTOR = ''; 
const STORAGE_KEY = "ics_checked_items";
const PROCESSED_ATTR = "data-ics-processed";
const ID_ATTR = "data-ics-id";
const SELECTOR_KEY = "ics_target_selector";
let TARGET_SELECTOR = null

function hashText(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return "ics_" + Math.abs(hash) + "_" + str.length;
}

function findItemLink(el) {
  // Prefer a link whose own text/area overlaps the item, skip our own checkbox wrapper
  const candidates = [...el.querySelectorAll("a[href]")].filter(
    (a) => !a.closest(".ics-checkbox-wrapper")
  );
  if (!candidates.length) return null;
  try {
    return new URL(candidates[0].getAttribute("href"), location.href).href;
  } catch {
    return null;
  }
}

function extractItemData(el) {
  return {
    text: el.innerText.trim().replace(/\s+/g, " ").slice(0, 500),
    html: el.innerHTML.slice(0, 2000),
    url: location.href,
    link: findItemLink(el),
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
  if (!TARGET_SELECTOR) return;
  document.querySelectorAll(TARGET_SELECTOR).forEach(injectCheckbox);
}

function cleanupInjectedCheckboxes() {
  document.querySelectorAll(".ics-checkbox-wrapper").forEach((w) => w.remove());
  document.querySelectorAll(`[${PROCESSED_ATTR}]`).forEach((el) => {
    el.removeAttribute(PROCESSED_ATTR);
    el.removeAttribute(ID_ATTR);
    el.classList.remove("ics-item-checked");
  });
}

async function loadSelectorAndScan() {
  const result = await chrome.storage.local.get(SELECTOR_KEY);
  TARGET_SELECTOR = result[SELECTOR_KEY] || null;
  if (TARGET_SELECTOR) scanForItems();
}

chrome.storage.onChanged.addListener((changes, area) =>{
  if (area !== "local") return;

  if (changes[SELECTOR_KEY]) {
    cleanupInjectedCheckboxes();
    TARGET_SELECTOR = changes[SELECTOR_KEY].newValue || null;
    if (TARGET_SELECTOR) scanForItems();
  }

  // bug fix 
  if (changes[STORAGE_KEY]) {
    const items = changes[STORAGE_KEY].newValue || {};
    document.querySelectorAll(`[${ID_ATTR}]`).forEach((el) => {
      const id = el.getAttribute(ID_ATTR);
      const checkbox = el.querySelector(".ics-checkbox");
      if (!checkbox) return;

      const isChecked = Boolean(items[id]);
      checkbox.checked = isChecked;
      el.classList.toggle("ics-item-checked", isChecked);
    });
  }
});


chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== "ICS_SELECT_ALL") return;
  if (!TARGET_SELECTOR) return;

  document.querySelectorAll(TARGET_SELECTOR).forEach((el) => {
    const checkbox = el.querySelector(".ics-checkbox");
    if (checkbox && !checkbox.checked) {
      checkbox.checked = true;
      const id = el.getAttribute(ID_ATTR);
      onCheckboxChange(el, id, checkbox);
    }
  });

  sendResponse({ ok: true });
});

loadSelectorAndScan();

const observer = new MutationObserver(() => {
  scanForItems();
});
observer.observe(document.documentElement, { childList: true, subtree: true });