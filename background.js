// This has all the AI part... Direct import was not working with extension.

const API_KEY = "sk-hc-v1-f2cfe3b79e9a473087801b2833bfa43306a3f3ccbf894239b9f49d4e973ef7cb"; //need to set env
const BASE_URL = "https://ai.hackclub.com/proxy/v1";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "GET_SELECTOR") {
    (async () => {
      try {
        const response = await fetch(`${BASE_URL}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${API_KEY}`,
          },
          body: JSON.stringify({
            model: "deepseek/deepseek-v4-pro",
            max_tokens: 10000,
            messages: [
              {
                role: "system",
                content: `You will receive an HTML Skeleton. Your role is to identify a CSS selector that represents ONLY ONE product or any kind of listing
Basically anything which is like a repeated container. So try to pick the smallest repeated containers that represent a product. ALWAYS prefer class selectors. Do not choose img,span, h1, p, etc etc.
Ignore navbars, headers,footers, ads.
Return one line in exactly this format:
const TARGET_SELECTOR = "your selector";
Do not include markdown. Do not explain your reasoning. Do not return anything else.`,
              },
              {
                role: "user",
                content: message.skeleton,
              },
            ],
          }),
        });
        if (!response.ok) {
          throw new Error(`API error: ${response.status} ${response.statusText}`);
        }
        const data = await response.json();
        const code = data.choices[0].message.content;
        sendResponse({ ok: true, code });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "GET_DETAILS") {
    (async () => {
      try {
        const response = await fetch(`${BASE_URL}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${API_KEY}`,
          },
          body: JSON.stringify({
            model: "deepseek/deepseek-v4-pro",
            max_tokens: 50000,
            messages: [
              {
                role: "system",
                content: `You will receive an HTML Skeleton of a product listing. Your role is to which CSS selector correspond to the main parts of that product.
Please return a raw JSON in the exact format
{
  "container": "selector or null",
  "gallery": "selector or null",
}
Prefer class selectors whenever possible. If an ID is clearly the best choice, that's fine too.
Container should be the outer wrapper that contains all the elements of the products. for gallery find the section containing the product images or image carousel.
Do not include markdown. Do not explain your reasoning. Do not return anything else.`,
              },
              {
                role: "user",
                content: message.skeleton,
              },
            ],
          }),
        });
        if (!response.ok) {
          throw new Error(`API error: ${response.status} ${response.statusText}`);
        }
        const data = await response.json();
        const code = data.choices[0].message.content;
        sendResponse({ ok: true, code });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

 
  return false;
});