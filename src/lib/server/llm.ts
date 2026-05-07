import { setDefaultResultOrder } from "node:dns";

try {
  setDefaultResultOrder("ipv4first");
} catch {}

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { content?: string };
  }>;
  error?: { message?: string; type?: string };
};

export type LlmConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  jsonMode: boolean;
};

export function readLlmConfig(): LlmConfig | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return null;
  }

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const jsonModeFlag = (process.env.OPENAI_JSON_MODE || "auto").toLowerCase();
  const jsonMode =
    jsonModeFlag === "off" || jsonModeFlag === "false"
      ? false
      : jsonModeFlag === "on" || jsonModeFlag === "true"
        ? true
        : !/minimax|moonshot|qwen|deepseek|spark|baichuan|zhipuai|zhipu|chatglm|kimi/i.test(`${baseUrl} ${model}`);

  return { baseUrl, apiKey, model, jsonMode };
}

export async function callChatJson<T>(input: {
  system: string;
  user: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<T> {
  const config = readLlmConfig();
  if (!config) {
    throw new Error("LLM 未配置：请设置环境变量 OPENAI_API_KEY（可选 OPENAI_BASE_URL、OPENAI_MODEL）。");
  }

  const messages: ChatMessage[] = [
    { role: "system", content: input.system },
    { role: "user", content: input.user },
  ];

  const body: Record<string, unknown> = {
    model: input.model ?? config.model,
    messages,
    temperature: input.temperature ?? 0.3,
    max_tokens: input.maxTokens ?? 8000,
  };
  if (config.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 120_000);

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`LLM 调用失败 ${response.status}：${text.slice(0, 400)}`);
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  if (payload.error) {
    throw new Error(`LLM 返回错误：${payload.error.message ?? payload.error.type ?? "unknown"}`);
  }

  const content = payload.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error("LLM 返回空内容。");
  }

  return parseJsonLoose<T>(content);
}

function parseJsonLoose<T>(raw: string): T {
  let text = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/```$/i, "").trim();

  try {
    return JSON.parse(text) as T;
  } catch {
    // continue to brace-extraction fallback
  }

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    const candidate = text.slice(start, end + 1);
    try {
      return JSON.parse(candidate) as T;
    } catch (error) {
      throw new Error(
        `LLM 返回非 JSON（抽取失败）：${(error as Error).message}\n---\n${candidate.slice(0, 400)}`,
      );
    }
  }

  throw new Error(`LLM 返回非 JSON：\n---\n${text.slice(0, 400)}`);
}
