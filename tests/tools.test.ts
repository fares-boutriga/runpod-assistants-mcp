import test from "node:test";
import assert from "node:assert/strict";
import {
  executeTool,
  formatToolError,
  runToolAsResponse,
  toolInputSchemas,
} from "../src/tools.js";
import type { AiServerClient, Assistant } from "../src/aiServerClient.js";

function sampleAssistant(id: string): Assistant {
  return {
    id,
    name: `Assistant ${id}`,
    description: null,
    base_model: "qwen2.5-14b",
    system_prompt: "",
    tools: [],
    tool_choice: "auto",
    response_format: null,
    generation: {},
    created_at: "2026-03-27T10:00:00",
    updated_at: "2026-03-27T10:00:00",
  };
}

function createMockClient(overrides: Partial<AiServerClient>): AiServerClient {
  return {
    listAssistants: async () => ({ object: "list", data: [] }),
    getAssistant: async (assistantId: string) => sampleAssistant(assistantId),
    createAssistant: async (payload: unknown) => ({ id: "created", payload }),
    updateAssistant: async (assistantId: string, payload: unknown) => ({ id: assistantId, payload }),
    deleteAssistant: async (assistantId: string) => ({ id: assistantId, deleted: true, object: "assistant" }),
    ...overrides,
  } as unknown as AiServerClient;
}

test("list_assistants executes through the client", async () => {
  const result = await executeTool("list_assistants", {}, {
    clientFactory: () => createMockClient({
      listAssistants: async () => ({ object: "list", data: [sampleAssistant("asst_1")] }),
    }),
  });

  assert.deepEqual(result, {
    object: "list",
    data: [sampleAssistant("asst_1")],
  });
});

test("create_assistant forwards ai_server field names including generation", async () => {
  const result = await executeTool("create_assistant", {
    name: "Ops helper",
    system_prompt: "Be concise",
    response_format: "json",
    generation: { temperature: 0.2 },
  }, {
    clientFactory: () => createMockClient({}),
  });

  assert.equal((result as { payload: { name: string } }).payload.name, "Ops helper");
  assert.equal((result as { payload: { response_format: string } }).payload.response_format, "json");
  assert.deepEqual((result as { payload: { generation: { temperature: number } } }).payload.generation, {
    temperature: 0.2,
  });
});

test("update_assistant requires at least one patch field", async () => {
  await assert.rejects(
    () => executeTool("update_assistant", { assistant_id: "asst_1" }, {
      clientFactory: () => createMockClient({}),
    }),
    /At least one field to update is required/,
  );
});

test("delete_assistant requires confirm=true", async () => {
  assert.throws(
    () => toolInputSchemas.delete_assistant.parse({
      assistant_id: "asst_1",
      confirm: false,
    }),
    /Invalid literal value/,
  );
});

test("runToolAsResponse returns tool errors for invalid input", async () => {
  const response = await runToolAsResponse("get_assistant", {}, {
    clientFactory: () => createMockClient({}),
  });

  assert.equal(response.isError, true);
  assert.match(response.content[0]?.text ?? "", /Invalid tool input/);
});

test("formatToolError returns readable plain errors", () => {
  const response = formatToolError(new Error("Missing ASSISTANTS_API_KEY"));
  assert.equal(response.isError, true);
  assert.equal(response.content[0]?.text, "Missing ASSISTANTS_API_KEY");
});
