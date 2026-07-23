import OpenAI from "openai";

const client = new OpenAI({
  apiKey: "sk-hc-v1-f2cfe3b79e9a473087801b2833bfa43306a3f3ccbf894239b9f49d4e973ef7cb",
  baseURL: "https://ai.hackclub.com/proxy/v1",
});

async function main() {
  const response = await client.chat.completions.create({
    model: "openai/gpt-5.6-sol-pro",
    max_tokens: 100,
    messages: [
      {
        role: "user",
        content: "Hello!"
      }
    ]
  });

  console.log(response.choices[0].message.content);
}

main().catch(console.error);