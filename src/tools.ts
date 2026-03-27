import * as z from "zod";
import {
  AiServerClient,
  AiServerClientError,
  type AssistantPatchPayload,
  type AssistantPayload,
  createAiServerClientFromEnv,
} from "./aiServerClient.js";

export type ToolResponse = {
  content: Array<{
    type: "text";
    text: string;
  }>;
  isError?: boolean;
};

type JsonRecord = Record<string, unknown>;
type ClientFactory = (env?: NodeJS.ProcessEnv) => AiServerClient;

const assistantGenerationSchema = z.object({
  temperature: z.number().optional(),
  top_p: z.number().optional(),
  max_tokens: z.number().int().optional(),
  stop: z.union([z.string(), z.array(z.string())]).optional(),
  presence_penalty: z.number().optional(),
  frequency_penalty: z.number().optional(),
}).partial();

const sharedAssistantFields = {
  description: z.string().optional(),
  base_model: z.string().optional(),
  system_prompt: z.string().optional(),
  tools: z.array(z.unknown()).optional(),
  tool_choice: z.enum(["auto", "none", "required"]).optional(),
  response_format: z.enum(["text", "json"]).optional(),
  generation: z.union([assistantGenerationSchema, z.record(z.unknown())]).optional(),
} as const;

const listAssistantsSchema = z.object({}).strict();
const getAssistantSchema = z.object({
  assistant_id: z.string().min(1),
}).strict();
const createAssistantSchema = z.object({
  name: z.string().min(1).max(256),
  ...sharedAssistantFields,
}).strict();
const updateAssistantBaseSchema = z.object({
  assistant_id: z.string().min(1),
  ...sharedAssistantFields,
  name: z.string().min(1).max(256).optional(),
}).strict();
const updateAssistantSchema = updateAssistantBaseSchema.refine(
  (value) => Object.keys(value).some((key) => key !== "assistant_id"),
  { message: "At least one field to update is required" },
);
const deleteAssistantSchema = z.object({
  assistant_id: z.string().min(1),
  confirm: z.literal(true),
}).strict();

export const toolInputSchemas = {
  list_assistants: listAssistantsSchema,
  get_assistant: getAssistantSchema,
  create_assistant: createAssistantSchema,
  update_assistant: updateAssistantSchema,
  delete_assistant: deleteAssistantSchema,
};

export type ToolName = keyof typeof toolInputSchemas;

type ToolInputShapes = {
  list_assistants: typeof listAssistantsSchema.shape;
  get_assistant: typeof getAssistantSchema.shape;
  create_assistant: typeof createAssistantSchema.shape;
  update_assistant: typeof updateAssistantBaseSchema.shape;
  delete_assistant: typeof deleteAssistantSchema.shape;
};

function formatJsonResult(payload: unknown): ToolResponse {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export function formatToolError(error: unknown): ToolResponse {
  if (error instanceof z.ZodError) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Invalid tool input: ${JSON.stringify(error.flatten(), null, 2)}`,
        },
      ],
    };
  }

  if (error instanceof AiServerClientError) {
    const details = error.details === undefined ? "" : `\nDetails: ${JSON.stringify(error.details, null, 2)}`;
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `${error.message}${details}`,
        },
      ],
    };
  }

  if (error instanceof Error) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: error.message,
        },
      ],
    };
  }

  return {
    isError: true,
    content: [
      {
        type: "text",
        text: "Unknown MCP tool error",
      },
    ],
  };
}

function extractCreatePayload(args: z.infer<typeof createAssistantSchema>): AssistantPayload {
  return {
    name: args.name,
    description: args.description,
    base_model: args.base_model,
    system_prompt: args.system_prompt,
    tools: args.tools,
    tool_choice: args.tool_choice,
    response_format: args.response_format,
    generation: args.generation,
  };
}

function extractUpdatePayload(args: z.infer<typeof updateAssistantBaseSchema>): AssistantPatchPayload {
  const payload: AssistantPatchPayload = {};
  const candidateEntries: Array<[keyof AssistantPatchPayload, unknown]> = [
    ["name", args.name],
    ["description", args.description],
    ["base_model", args.base_model],
    ["system_prompt", args.system_prompt],
    ["tools", args.tools],
    ["tool_choice", args.tool_choice],
    ["response_format", args.response_format],
    ["generation", args.generation],
  ];

  for (const [key, value] of candidateEntries) {
    if (value !== undefined) {
      (payload as JsonRecord)[key] = value;
    }
  }

  return payload;
}

export async function executeTool(
  name: ToolName,
  rawArgs: unknown,
  options?: {
    clientFactory?: ClientFactory;
    env?: NodeJS.ProcessEnv;
  },
): Promise<unknown> {
  const clientFactory = options?.clientFactory ?? createAiServerClientFromEnv;
  const client = clientFactory(options?.env);

  switch (name) {
    case "list_assistants":
      listAssistantsSchema.parse(rawArgs ?? {});
      return client.listAssistants();
    case "get_assistant": {
      const args = getAssistantSchema.parse(rawArgs ?? {});
      return client.getAssistant(args.assistant_id);
    }
    case "create_assistant": {
      const args = createAssistantSchema.parse(rawArgs ?? {});
      return client.createAssistant(extractCreatePayload(args));
    }
    case "update_assistant": {
      const args = updateAssistantSchema.parse(rawArgs ?? {});
      return client.updateAssistant(args.assistant_id, extractUpdatePayload(args));
    }
    case "delete_assistant": {
      const args = deleteAssistantSchema.parse(rawArgs ?? {});
      return client.deleteAssistant(args.assistant_id);
    }
    default:
      throw new Error(`Unsupported tool: ${name}`);
  }
}

export async function runToolAsResponse(
  name: ToolName,
  rawArgs: unknown,
  options?: {
    clientFactory?: ClientFactory;
    env?: NodeJS.ProcessEnv;
  },
): Promise<ToolResponse> {
  try {
    const result = await executeTool(name, rawArgs, options);
    return formatJsonResult(result);
  } catch (error) {
    return formatToolError(error);
  }
}

export const toolMetadata: Record<ToolName, { description: string; inputSchema: ToolInputShapes[ToolName] }> = {
  list_assistants: {
    description: "List all assistants exposed by ai_server.",
    inputSchema: listAssistantsSchema.shape,
  },
  get_assistant: {
    description: "Fetch one assistant by assistant_id.",
    inputSchema: getAssistantSchema.shape,
  },
  create_assistant: {
    description: "Create a new assistant using the ai_server assistant schema.",
    inputSchema: createAssistantSchema.shape,
  },
  update_assistant: {
    description: "Update an existing assistant by assistant_id.",
    inputSchema: updateAssistantBaseSchema.shape,
  },
  delete_assistant: {
    description: "Delete an assistant by assistant_id. confirm must be true.",
    inputSchema: deleteAssistantSchema.shape,
  },
};
