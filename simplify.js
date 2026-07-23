import OpenAI from "openai";

const client = new OpenAI({
  apiKey: "sk-hc-v1-f2cfe3b79e9a473087801b2833bfa43306a3f3ccbf894239b9f49d4e973ef7cb",
  baseURL: "https://ai.hackclub.com/proxy/v1",
});
//This part simplifies the HTML into a bare skeleton.
const runBtn = document.getElementById("run");
const status = document.getElementById("status");

const MAX_TEXT = 50;
const MIN_REPEAT = 3;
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

runBtn.addEventListener("click", async () => {
  status.textContent = "Scanning page...";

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

    console.clear();
    console.log(result);

    const lineCount = result ? result.split("\n").length : 0;
    status.textContent = `Done — ${lineCount} lines. Check console.`;
  } catch (err) {
    console.error(err);
    status.textContent = "Error: " + err.message;
  }
});

const response = await client.chat.completions.create({
    model: "openai/gpt-5.6-sol-pro",
    max_tokens: 150,
    messages: [
        {
            role: "system",
            content: `You will receive an HTML Skeleton. Your role is to identify a CSS selector that represents ONLY ONE product or any kind of listing
            Basically anything which is like a repeated container. So try to pick the smallest repeated containers that represent a product. ALWAYS prefer class selectors. Do not choose img,span, h1, p, etc etc.
            Ignore navbars, headers,footers, ads. 
            Return one line in exactly this format:
                const TARGET_SELECTOR = "your selector";
                Do not include markdown. Do not explain your reasoning. Do not return anything else.`
        },
        {
            role: "user",
            content: result
        }
    ]
});

const code = response.choices[0].message.content;

console.log(code);

const runBtn = document.getElementById("run");
const status = document.getElementById("status");

const MAX_TEXT = 50;
const MIN_REPEAT = 3;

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

runBtn.addEventListener("click", async () => {
  status.textContent = "Scanning page...";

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

    console.clear();
    console.log(result);

    const lineCount = result ? result.split("\n").length : 0;
    status.textContent = `Scanned ${lineCount} lines. Asking model for selector...`;

    // Delegate the actual API call to the background service worker,
    // which is exempt from CORS given the right host_permissions.
    const response = await chrome.runtime.sendMessage({
      type: "GET_SELECTOR",
      skeleton: result,
    });

    if (!response.ok) {
      throw new Error(response.error);
    }

    console.log(response.code);
    status.textContent = "Done — selector logged to console.";
  } catch (err) {
    console.error(err);
    status.textContent = "Error: " + err.message;
  }
});