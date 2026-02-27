/**
 * ruvnet MCP skill: wraps opensrc-mcp operations for use inside
 * Claude Code agent loops and agentic-flow pipelines.
 *
 * Exposes: fetch | tree | grep | astGrep | read | readMany | search
 */

export type OpensrcOp =
  | { op: "fetch";    source: string }
  | { op: "tree";     source: string; depth?: number }
  | { op: "grep";     pattern: string; sources?: string[]; include?: string }
  | { op: "astGrep";  source: string; pattern: string }
  | { op: "read";     source: string; file: string }
  | { op: "readMany"; source: string; files: string[] }
  | { op: "search";   query: string;  pkg?: string; limit?: number };

// Call via Claude Code MCP bridge
export async function callOpensrc(op: OpensrcOp): Promise<unknown> {
  // In Claude Code the MCP server handles this automatically via .claude/settings.json
  // This wrapper is for use in agentic-flow pipelines calling the skill programmatically
  const { op: action, ...params } = op as any;
  const res = await fetch("http://localhost:3742/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ method: `opensrc.${action}`, params }),
  });
  return res.json();
}

// ── Convenience helpers ────────────────────────────────────────────────

export const opensrc = {
  fetch:   (source: string)                     => callOpensrc({ op: "fetch", source }),
  tree:    (source: string, depth = 2)          => callOpensrc({ op: "tree", source, depth }),
  grep:    (pattern: string, sources?: string[]) => callOpensrc({ op: "grep", pattern, sources }),
  astGrep: (source: string, pattern: string)    => callOpensrc({ op: "astGrep", source, pattern }),
  read:    (source: string, file: string)        => callOpensrc({ op: "read", source, file }),
  readMany:(source: string, files: string[])    => callOpensrc({ op: "readMany", source, files }),
};
