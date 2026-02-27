# ruvnet-src-intel -- Agent Context

## What this repo does
Fetches full source of all ruvnet packages via opensrc, indexes them into
an AgentDB SQLite store using RuVector RVF chunking format, and exposes
fast full-text search and MCP-based structural search to coding agents.

## Key commands
- `mise run ctx` / `npm run ctx`     -> fetch all source + index into AgentDB
- `npm run search "<query>"`          -> FTS over all indexed chunks
- `npm run refresh`                   -> re-fetch + re-index on version bump

## Source packages indexed
| Package | Repo |
|---------|------|
| claude-flow | ruvnet/claude-flow |
| RuVector | ruvnet/RuVector |
| ruvllm | ruvnet/ruvllm |
| ruvltra | ruvnet/ruvltra |
| ruv-fann | ruvnet/ruv-fann |
| agentic-flow | ruvnet/agentic-flow |

## Architecture
```
opensrc/ (fetched source)
  -> src/index-skill.ts (RVF chunker + SQLite indexer)
  -> agentdb.sqlite (FTS5-backed chunk store)
  -> src/search.ts (CLI search over chunks)
  -> src/mcp-skill.ts (MCP bridge for agent loops)
```

## MCP tools available (via opensrc-mcp)
- `opensrc.fetch` -- fetch a package's full source
- `opensrc.tree` -- list file tree for a package
- `opensrc.grep` -- regex search across packages
- `opensrc.astGrep` -- structural AST search
- `opensrc.read` -- read a single file from a package
- `opensrc.readMany` -- read multiple files at once

## Database schema (agentdb.sqlite)
- `rvf_chunks` -- main chunk table (id, pkg, file, chunk_index, content, tokens, sha, indexed_at)
- `rvf_fts` -- FTS5 virtual table for full-text search over chunks
