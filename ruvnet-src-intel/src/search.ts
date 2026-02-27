/**
 * Fast full-text + grep search over AgentDB RVF store
 * Usage: npx ts-node src/search.ts "<query>" [--pkg=claude-flow] [--limit=20]
 */

import Database from "better-sqlite3";
import path from "path";

const DB_PATH = path.resolve("agentdb.sqlite");
const args    = process.argv.slice(2);
const query   = args.find((a) => !a.startsWith("--")) ?? "";
const pkgFlag = args.find((a) => a.startsWith("--pkg="))?.split("=")[1];
const limit   = parseInt(args.find((a) => a.startsWith("--limit="))?.split("=")[1] ?? "10");

if (!query) {
  console.log("Usage: npx ts-node src/search.ts \"<query>\" [--pkg=<name>] [--limit=20]");
  process.exit(0);
}

const db = new Database(DB_PATH, { readonly: true });

// ── FTS search ─────────────────────────────────────────────────────────

let sql = `
  SELECT c.id, c.pkg, c.file, c.chunk_index, c.tokens,
         snippet(rvf_fts, 3, '>', '<', '...', 16) AS snippet
  FROM rvf_fts f
  JOIN rvf_chunks c ON c.id = f.id
  WHERE rvf_fts MATCH ?
`;
const params: unknown[] = [query];

if (pkgFlag) {
  sql += ` AND c.pkg = ?`;
  params.push(pkgFlag);
}

sql += ` ORDER BY rank LIMIT ?`;
params.push(limit);

const rows = db.prepare(sql).all(...params) as any[];

if (!rows.length) {
  console.log(`\nNo results for "${query}"\n`);
  db.close();
  process.exit(0);
}

console.log(`\n"${query}" -- ${rows.length} result(s)\n`);
for (const r of rows) {
  console.log(`  ${r.pkg} / ${r.file} [chunk ${r.chunk_index}]`);
  console.log(`      ${r.snippet.replace(/\n/g, " ").slice(0, 200)}`);
  console.log();
}

db.close();
