import test from "node:test";
import assert from "node:assert/strict";
import {
  AiServerClient,
  AiServerClientError,
  createAiServerClientFromEnv,
  loadClientConfigFromEnv,
} from "../src/aiServerClient.js";

function createJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
    },
  });
}

test("loadClientConfigFromEnv reads required configuration", () => {
  const config = loadClientConfigFromEnv({
    ASSISTANTS_API_BASE_URL: "http://localhost:8080/v1",
    ASSISTANTS_API_KEY: "team-key",
    ASSISTANTS_API_TIMEOUT_MS: "1500",
  });

  assert.deepEqual(config, {
    baseUrl: "http://localhost:8080/v1",
    apiKey: "team-key",
    timeoutMs: 1500,
  });
});

test("createAiServerClientFromEnv throws when required env vars are missing", () => {
  assert.throws(
    () => createAiServerClientFromEnv({ ASSISTANTS_API_BASE_URL: "http://localhost:8080/v1" }),
    /Missing ASSISTANTS_API_KEY/,
  );
});

test("AiServerClient lists assistants", async () => {
  const client = new AiServerClient({
    baseUrl: "http://localhost:8080/v1/",
    apiKey: "team-key",
    fetchImpl: async (input, init) => {
      assert.equal(String(input), "http://localhost:8080/v1/assistants");
      assert.equal(init?.method, "GET");
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer team-key");
      return createJsonResponse(200, {
        object: "list",
        data: [{ id: "asst_1", name: "Assistant 1" }],
      });
    },
  });

  const result = await client.listAssistants();
  assert.equal(result.object, "list");
  assert.equal(result.data[0]?.id, "asst_1");
});

test("AiServerClient gets a single assistant", async () => {
  const client = new AiServerClient({
    baseUrl: "http://localhost:8080/v1",
    apiKey: "team-key",
    fetchImpl: async (input) => {
      assert.equal(String(input), "http://localhost:8080/v1/assistants/asst_123");
      return createJsonResponse(200, {
        id: "asst_123",
        name: "Assistant 123",
        description: null,
        base_model: "qwen2.5-14b",
        system_prompt: "",
        tools: [],
        tool_choice: "auto",
        response_format: null,
        generation: {},
        created_at: "2026-03-27T10:00:00",
        updated_at: "2026-03-27T10:00:00",
      });
    },
  });

  const result = await client.getAssistant("asst_123");
  assert.equal(result.id, "asst_123");
});

test("AiServerClient creates assistants with JSON body", async () => {
  const client = new AiServerClient({
    baseUrl: "http://localhost:8080/v1",
    apiKey: "team-key",
    fetchImpl: async (_input, init) => {
      assert.equal(init?.method, "POST");
      assert.match(String(init?.body), /"name":"Ops helper"/);
      return createJsonResponse(200, {
        id: "asst_new",
        name: "Ops helper",
      });
    },
  });

  const result = await client.createAssistant({
    name: "Ops helper",
    system_prompt: "Be concise",
  });
  assert.equal(result.id, "asst_new");
});

test("AiServerClient patches assistants with JSON body", async () => {
  const client = new AiServerClient({
    baseUrl: "http://localhost:8080/v1",
    apiKey: "team-key",
    fetchImpl: async (input, init) => {
      assert.equal(String(input), "http://localhost:8080/v1/assistants/asst_patch");
      assert.equal(init?.method, "PATCH");
      assert.match(String(init?.body), /"tool_choice":"required"/);
      return createJsonResponse(200, {
        id: "asst_patch",
        name: "Patched assistant",
      });
    },
  });

  const result = await client.updateAssistant("asst_patch", {
    tool_choice: "required",
  });
  assert.equal(result.id, "asst_patch");
});

test("AiServerClient deletes assistants", async () => {
  const client = new AiServerClient({
    baseUrl: "http://localhost:8080/v1",
    apiKey: "team-key",
    fetchImpl: async (_input, init) => {
      assert.equal(init?.method, "DELETE");
      return createJsonResponse(200, {
        id: "asst_delete",
        deleted: true,
        object: "assistant",
      });
    },
  });

  const result = await client.deleteAssistant("asst_delete");
  assert.equal(result.deleted, true);
});

test("AiServerClient surfaces ai_server errors with status and message", async () => {
  const client = new AiServerClient({
    baseUrl: "http://localhost:8080/v1",
    apiKey: "team-key",
    fetchImpl: async () => createJsonResponse(404, {
      error: {
        message: "Assistant not found",
        code: "not_found",
      },
    }),
  });

  await assert.rejects(
    () => client.getAssistant("missing"),
    (error: unknown) => {
      assert.ok(error instanceof AiServerClientError);
      assert.equal(error.status, 404);
      assert.match(error.message, /Assistant not found/);
      return true;
    },
  );
});
