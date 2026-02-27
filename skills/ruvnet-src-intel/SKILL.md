---
name: ruvnet-src-intel
description: Fetch, index, and search ruvnet package source code using opensrc + AgentDB/RuVector. Use when you need to search across ruvnet packages (claude-flow, RuVector, ruvllm, ruvltra, ruv-fann, agentic-flow), index source into RVF chunks, or query the AgentDB store.
metadata:
  internal: true
---

# ruvnet-src-intel -- opensrc + AgentDB/RuVector Indexing

Fetches full source of all ruvnet packages via opensrc, indexes them into
an AgentDB SQLite store using RuVector RVF chunking format, and exposes
fast full-text search and MCP-based structural search to coding agents.

## Setup

```bash
cd ruvnet-src-intel
npm install
```

## Key Commands

| Command | Description |
|---------|-------------|
| `npm run ctx` | Full bootstrap: fetch all source + index into AgentDB |
| `npm run fetch` | Fetch source for all ruvnet packages via opensrc |
| `npm run index` | Parse + index all fetched source into RVF chunks |
| `npm run search "<query>"` | Full-text search over all indexed chunks |
| `npm run refresh` | Re-fetch + re-index (use after version bumps) |

With mise installed, you can also use `mise run ctx`, `mise run fetch-all`, etc.

## Search Usage

```bash
# Basic search
npm run search "AgentSwarm"

# Filter by package
npm run search "embed" -- --pkg=RuVector --limit=5

# Search inference code
npm run search "inference" -- --pkg=ruvllm
```

## Source Packages Indexed

| Package | Repo | Description |
|---------|------|-------------|
| claude-flow | ruvnet/claude-flow | Agent orchestration framework |
| RuVector | ruvnet/RuVector | Vector store / RVF format |
| ruvllm | ruvnet/ruvllm | LLM inference |
| ruvltra | ruvnet/ruvltra | Ultra-fast utilities |
| ruv-fann | ruvnet/ruv-fann | Neural network library |
| agentic-flow | ruvnet/agentic-flow | Agentic pipeline framework |

## Architecture

```
ruvnet-src-intel/
├── opensrc/              # Fetched source (via opensrc CLI)
├── agentdb.sqlite        # SQLite FTS5-backed chunk store
├── src/
│   ├── index-skill.ts    # RVF chunker: splits files into 120-line
│   │                     # overlapping chunks, stores in SQLite
│   ├── search.ts         # CLI full-text search over AgentDB
│   └── mcp-skill.ts      # MCP bridge for agent loop integration
├── .claude/settings.json # opensrc-mcp server configuration
└── mise.toml             # Task runner config
```

## How the Indexer Works

1. Scans `opensrc/` for fetched package directories
2. Globs all `.ts`, `.js`, `.mjs`, `.cjs`, `.json`, `.md` files
3. Splits each file into 120-line chunks with 10-line overlap
4. Computes SHA1 hash per chunk for deduplication
5. Upserts into `rvf_chunks` table + `rvf_fts` FTS5 virtual table
6. Writes `opensrc/rvf-manifest.json` with index metadata

## Database Schema

- **`rvf_chunks`** -- id, pkg, file, chunk_index, content, tokens, sha, indexed_at
- **`rvf_fts`** -- FTS5 virtual table over id, pkg, file, content

## MCP Tools (via opensrc-mcp)

When the opensrc MCP server is running, these tools are available:

- `opensrc.fetch` -- fetch a package's full source
- `opensrc.tree` -- list file tree for a package
- `opensrc.grep` -- regex search across packages
- `opensrc.astGrep` -- structural AST search
- `opensrc.read` -- read a single file from a package
- `opensrc.readMany` -- read multiple files at once

## Programmatic MCP Access

```typescript
import { opensrc } from './src/mcp-skill';

// Fetch source
await opensrc.fetch('ruvnet/claude-flow');

// Grep across packages
await opensrc.grep('RVFChunk', ['RuVector']);

// AST pattern search
await opensrc.astGrep('claude-flow', 'class $NAME extends $BASE');

// Read a specific file
await opensrc.read('ruvllm', 'src/index.ts');
```
