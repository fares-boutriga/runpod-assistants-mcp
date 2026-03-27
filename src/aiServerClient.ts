export type AssistantGeneration = {
  temperature?: number | null;
  top_p?: number | null;
  max_tokens?: number | null;
  stop?: string | string[] | null;
  presence_penalty?: number | null;
  frequency_penalty?: number | null;
};

export type AssistantPayload = {
  name: string;
  description?: string | null;
  base_model?: string | null;
  system_prompt?: string;
  tools?: unknown[];
  tool_choice?: "auto" | "none" | "required";
  response_format?: "text" | "json" | null;
  generation?: AssistantGeneration | Record<string, unknown>;
};

export type AssistantPatchPayload = {
  name?: string;
  description?: string | null;
  base_model?: string | null;
  system_prompt?: string | null;
  tools?: unknown[];
  tool_choice?: "auto" | "none" | "required";
  response_format?: "text" | "json" | null;
  generation?: AssistantGeneration | Record<string, unknown>;
};

export type Assistant = {
  id: string;
  name: string;
  description: string | null;
  base_model: string;
  system_prompt: string;
  tools: unknown[];
  tool_choice: string;
  response_format: Record<string, unknown> | null;
  generation: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type AssistantListResponse = {
  object: "list";
  data: Assistant[];
};

type FetchLike = typeof fetch;

type AiServerClientOptions = {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type ErrorShape = {
  error?: {
    message?: string;
    code?: string;
    details?: unknown;
  };
};

export class AiServerClientError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "AiServerClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function parseTimeout(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("ASSISTANTS_API_TIMEOUT_MS must be a positive number");
  }
  return parsed;
}

export function loadClientConfigFromEnv(env: NodeJS.ProcessEnv = process.env): {
  baseUrl: string;
  apiKey: string;
  timeoutMs?: number;
} {
  const baseUrl = env.ASSISTANTS_API_BASE_URL?.trim();
  const apiKey = env.ASSISTANTS_API_KEY?.trim();

  if (!baseUrl) {
    throw new Error("Missing ASSISTANTS_API_BASE_URL");
  }
  if (!apiKey) {
    throw new Error("Missing ASSISTANTS_API_KEY");
  }

  return {
    baseUrl,
    apiKey,
    timeoutMs: parseTimeout(env.ASSISTANTS_API_TIMEOUT_MS),
  };
}

async function parseResponseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return JSON.parse(text);
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function buildErrorMessage(status: number, body: unknown): string {
  const shapedBody = body as ErrorShape | string | null;
  if (typeof shapedBody === "string" && shapedBody.trim()) {
    return `ai_server request failed (${status}): ${shapedBody.trim()}`;
  }

  const serverMessage = shapedBody && typeof shapedBody === "object"
    ? shapedBody.error?.message
    : undefined;

  if (serverMessage) {
    return `ai_server request failed (${status}): ${serverMessage}`;
  }

  return `ai_server request failed with status ${status}`;
}

export class AiServerClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(options: AiServerClientOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async listAssistants(): Promise<AssistantListResponse> {
    return this.request<AssistantListResponse>("/assistants", { method: "GET" });
  }

  async getAssistant(assistantId: string): Promise<Assistant> {
    return this.request<Assistant>(`/assistants/${encodeURIComponent(assistantId)}`, {
      method: "GET",
    });
  }

  async createAssistant(payload: AssistantPayload): Promise<Assistant> {
    return this.request<Assistant>("/assistants", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateAssistant(assistantId: string, payload: AssistantPatchPayload): Promise<Assistant> {
    return this.request<Assistant>(`/assistants/${encodeURIComponent(assistantId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async deleteAssistant(assistantId: string): Promise<{ id: string; deleted: boolean; object: string }> {
    return this.request<{ id: string; deleted: boolean; object: string }>(
      `/assistants/${encodeURIComponent(assistantId)}`,
      { method: "DELETE" },
    );
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${this.apiKey}`);
    headers.set("Accept", "application/json");
    if (init.body !== undefined) {
      headers.set("Content-Type", "application/json");
    }

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Unable to reach ai_server: ${error.message}`);
      }
      throw new Error("Unable to reach ai_server");
    }

    const body = await parseResponseBody(response);
    if (!response.ok) {
      const shapedBody = body as ErrorShape | null;
      throw new AiServerClientError(
        buildErrorMessage(response.status, body),
        response.status,
        shapedBody?.error?.code,
        shapedBody?.error?.details ?? body,
      );
    }

    return body as T;
  }
}

export function createAiServerClientFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl?: FetchLike,
): AiServerClient {
  const config = loadClientConfigFromEnv(env);
  return new AiServerClient({
    ...config,
    fetchImpl,
  });
}
