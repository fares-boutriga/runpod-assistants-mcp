# Assistants MCP For Codex

This project provides a stdio MCP server that lets Codex manage assistants exposed by `ai_server`.

Scope in v1:
- list assistants
- get one assistant
- create an assistant
- update an assistant
- delete an assistant

Out of scope in v1:
- threads and runs
- custom tool registration and linking
- RAG file linking
- any per-user permission model inside the MCP

The MCP uses one shared service credential to call `ai_server`. That credential belongs to the MCP integration, not to individual teammates.

## Prerequisites

- Node.js 22 or newer
- Access to this repository
- A reachable `ai_server` instance
- A shared MCP service key that is valid for the `ai_server` `/v1/*` endpoints

The `ai_server` assistant CRUD endpoints used by this MCP are:
- `GET /v1/assistants`
- `GET /v1/assistants/{assistant_id}`
- `POST /v1/assistants`
- `PATCH /v1/assistants/{assistant_id}`
- `DELETE /v1/assistants/{assistant_id}`

## Developer Setup

This section is only for people working on this repository locally.

If a teammate uses the MCP through GitHub + `npx`, they do not need to clone the repo, run `npm install`, or run `npm run build`.

Clone, install, and build only if you want to:
- develop the MCP
- run tests locally
- use the local checkout workflow instead of `npx`

```bash
npm install
npm run build
```

You can also run the verification suite:

```bash
npm test
```

## How Teammates Can Use It

There are now 2 supported ways to run this MCP with Codex:

- `npx` from GitHub
- local checkout

`cwd` must always be a local path. A GitHub URL cannot be used as `cwd`.

### Option 1: Run Through `npx` From GitHub

This is the recommended team setup if you want teammates to use the MCP without manually cloning and building the repo first.

Use this GitHub repository directly:
- `fares-boutriga/runpod-assistants-mcp`

Windows:

```toml
[mcp_servers.assistants]
command = "npx"
args = ["-y", "github:fares-boutriga/runpod-assistants-mcp"]
cwd = "C:\\Users\\<user>"
env = { ASSISTANTS_API_BASE_URL = "http://localhost:8080/v1", ASSISTANTS_API_KEY = "your-shared-service-key" }
```

macOS/Linux:

```toml
[mcp_servers.assistants]
command = "npx"
args = ["-y", "github:fares-boutriga/runpod-assistants-mcp"]
cwd = "/Users/<user>"
env = { ASSISTANTS_API_BASE_URL = "http://localhost:8080/v1", ASSISTANTS_API_KEY = "your-shared-service-key" }
```

Notes:
- teammates still need Node.js and `npx`
- `cwd` can be any local folder they already have access to
- `cwd` must not be a GitHub URL
- Codex will launch the MCP through `npx` using this GitHub repo
- teammates do not need to clone this repo
- teammates do not need to run `npm install`
- teammates do not need to run `npm run build`

### Option 2: Local checkout

Use this if the repo is already cloned on the teammate machine.

```toml
[mcp_servers.assistants]
command = "node"
args = ["dist/src/index.js"]
cwd = "C:\\path\\to\\runpod_assistatnts_mcp"
env = { ASSISTANTS_API_BASE_URL = "http://localhost:8080/v1", ASSISTANTS_API_KEY = "your-shared-service-key" }
```

Before first use:

```bash
npm install
npm run build
```

The repo is also set up as an executable package:
- it exposes the `assistants-mcp-server` CLI through the `bin` field
- it builds automatically on Git installs through the `prepare` script
- it can later be published to npm if you want an npm-based install path

## Environment Variables

The MCP reads these variables when a tool is called:

- `ASSISTANTS_API_BASE_URL`
  Example: `http://localhost:8080/v1`
- `ASSISTANTS_API_KEY`
  Shared MCP service credential used to access all assistants through `ai_server`
- `ASSISTANTS_API_TIMEOUT_MS`
  Optional request timeout in milliseconds. Default: `10000`

You can start from [.env.example](/C:/Users/boutr/Desktop/proxiweb/ai_projects/runpod_assistatnts_mcp/.env.example).

## Codex Configuration

Add the MCP server to your Codex config.

Recommended Windows example using GitHub + `npx`:

```toml
[mcp_servers.assistants]
command = "npx"
args = ["-y", "github:fares-boutriga/runpod-assistants-mcp"]
cwd = "C:\\Users\\<user>"
env = { ASSISTANTS_API_BASE_URL = "http://localhost:8080/v1", ASSISTANTS_API_KEY = "your-shared-service-key" }
```

Recommended macOS/Linux example using GitHub + `npx`:

```toml
[mcp_servers.assistants]
command = "npx"
args = ["-y", "github:fares-boutriga/runpod-assistants-mcp"]
cwd = "/Users/<user>"
env = { ASSISTANTS_API_BASE_URL = "http://localhost:8080/v1", ASSISTANTS_API_KEY = "your-shared-service-key" }
```

Windows example for a local checkout:

```toml
[mcp_servers.assistants]
command = "node"
args = ["dist/src/index.js"]
cwd = "C:\\Users\\boutr\\Desktop\\proxiweb\\ai_projects\\runpod_assistatnts_mcp"
env = { ASSISTANTS_API_BASE_URL = "http://localhost:8080/v1", ASSISTANTS_API_KEY = "your-shared-service-key" }
```

macOS/Linux example for a local checkout:

```toml
[mcp_servers.assistants]
command = "node"
args = ["dist/src/index.js"]
cwd = "/path/to/runpod_assistatnts_mcp"
env = { ASSISTANTS_API_BASE_URL = "http://localhost:8080/v1", ASSISTANTS_API_KEY = "your-shared-service-key" }
```

After editing `~/.codex/config.toml`, restart Codex so it reloads MCP servers.

If you run from GitHub through `npx`, use a local folder such as the user home directory for `cwd`. The important part is that `cwd` is a real local directory, not a URL.

## Available Tools

### `list_assistants`

Lists every assistant visible through the shared MCP credential.

Input:

```json
{}
```

### `get_assistant`

Fetches one assistant by id.

Input:

```json
{
  "assistant_id": "asst_123"
}
```

### `create_assistant`

Creates an assistant using the same field names accepted by `ai_server`.

Input fields:
- `name` required
- `description` optional
- `base_model` optional
- `system_prompt` optional
- `tools` optional
- `tool_choice` optional: `auto`, `none`, `required`
- `response_format` optional: `text`, `json`
- `generation` optional

Example:

```json
{
  "name": "Ops helper",
  "description": "Assistant for SRE tasks",
  "system_prompt": "You are a concise SRE assistant.",
  "tool_choice": "auto",
  "response_format": "json",
  "generation": {
    "temperature": 0.2
  }
}
```

### `update_assistant`

Updates an existing assistant. `assistant_id` is required and you must send at least one field to patch.

Example:

```json
{
  "assistant_id": "asst_123",
  "tool_choice": "required",
  "system_prompt": "Always call a tool before answering."
}
```

### `delete_assistant`

Deletes an assistant. This tool requires `confirm=true` to reduce accidental deletion from Codex.

Example:

```json
{
  "assistant_id": "asst_123",
  "confirm": true
}
```

## Example Codex Prompts

Use prompts like these inside Codex once the MCP is loaded:

- `List all assistants from the assistants MCP.`
- `Show assistant asst_123 from the assistants MCP.`
- `Create an assistant named Ops helper with system prompt "You are a concise SRE assistant." and tool_choice auto.`
- `Update assistant asst_123 to use tool_choice required and response_format json.`
- `Delete assistant asst_123 with confirmation.`

## Troubleshooting

`Codex does not show the MCP`
- Check the `cwd`, `command`, and `args` values in `~/.codex/config.toml`.
- If you use a local checkout, make sure you ran `npm install` and `npm run build`.
- If you use GitHub + `npx`, make sure the teammate machine has Node.js and `npx`.
- Restart Codex after changing the config.

`Missing ASSISTANTS_API_BASE_URL` or `Missing ASSISTANTS_API_KEY`
- The MCP was launched without the required env vars.
- Add them to the Codex MCP config and restart Codex.

`ai_server request failed (401)` or `ai_server request failed (403)`
- The shared MCP service key is wrong or no longer valid.

`ai_server request failed (404): Assistant not found`
- The assistant id does not exist in `ai_server`.

`Invalid tool input`
- Codex called the tool with a body that does not match the assistant schema.
- Check required fields, enum values, and `confirm=true` for deletes.
