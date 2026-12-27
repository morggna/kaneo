function reasoningEffort() {
  const value = process.env.CRAFT_AI_REASONING_EFFORT?.trim().toLowerCase();
  switch (value) {
    case "off":
      return undefined;
    case "none":
    case "medium":
    case "high":
      return value;
    default:
      return "low";
  }
}
export function craftAiConfig() {
  const baseUrl = (process.env.CRAFT_AI_BASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const apiKey = process.env.CRAFT_AI_API_KEY?.trim();
  if (!apiKey || !/^https?:\/\//.test(baseUrl) || !URL.canParse(baseUrl))
    return;
  const url = new URL(baseUrl);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== "https:" &&
      !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(baseUrl))
  )
    return;
  if (
    url.protocol === "http:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    return;
  return {
    baseUrl,
    apiKey,
    reasoningEffort: reasoningEffort(),
    model: process.env.CRAFT_AI_MODEL?.trim() || "gpt-6.2-sol",
  };
}
export function isCraftAiEnabled() {
  return !!craftAiConfig();
}
