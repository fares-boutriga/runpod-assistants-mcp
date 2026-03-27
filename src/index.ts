#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { runToolAsResponse, toolMetadata, type ToolName } from "./tools.js";

export function createServer() {
  const server = new McpServer({
    name: "assistants-mcp-server",
    version: "0.1.0",
  });

  const toolNames = Object.keys(toolMetadata) as ToolName[];
  for (const toolName of toolNames) {
    const metadata = toolMetadata[toolName];
    server.registerTool(
      toolName,
      {
        description: metadata.description,
        inputSchema: metadata.inputSchema,
      },
      async (args: unknown) => runToolAsResponse(toolName, args),
    );
  }

  return server;
}

async function main() {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("assistants-mcp-server running on stdio");
}

main().catch((error) => {
  console.error("assistants-mcp-server failed:", error);
  process.exit(1);
});
