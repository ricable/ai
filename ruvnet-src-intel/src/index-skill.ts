/**
 * ruvnet-src-intel: opensrc → RVF indexer
 * Parses all fetched opensrc packages into RuVector RVF chunks
 * stored in AgentDB (SQLite-backed vector store).
 */

import fs from "fs";
import path from "path";
import fg from "fast-glob";
import Database from "better-sqlite3";
import crypto from "crypto";

// ── Types ──────────────────────────────────────────────────────────────

interface RVFChunk {
  id: string;
  pkg: string;
  file: string;
  chunk_index: number;
  content: string;
  tokens: number;
  sha: string;
}

interface SourceIndex {
  sources: Array<{ name: string; path: string; version?: string }>;
}

// ── Config ─────────────────────────────────────────────────────────────

const OPENSRC_DIR = path.resolve("opensrc");
const DB_PATH     = path.resolve("agentdb.sqlite");
const CHUNK_SIZE  = 120;   // lines per chunk
const OVERLAP     = 10;    // line overlap between chunks
const EXTS        = ["ts", "js", "mjs", "cjs", "json", "md"];

// ── DB bootstrap ───────────────────────────────────────────────────────

function initDB(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rvf_chunks (
      id          TEXT PRIMARY KEY,
      pkg         TEXT NOT NULL,
      file        TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      content     TEXT NOT NULL,
      tokens      INTEGER NOT NULL,
      sha         TEXT NOT NULL,
      indexed_at  INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pkg   ON rvf_chunks(pkg);
    CREATE INDEX IF NOT EXISTS idx_file  ON rvf_chunks(file);
    CREATE INDEX IF NOT EXISTS idx_sha   ON rvf_chunks(sha);

    CREATE VIRTUAL TABLE IF NOT EXISTS rvf_fts USING fts5(
      id UNINDEXED,
      pkg,
      file,
      content
    );
  `);
}

// ── Chunker ────────────────────────────────────────────────────────────

function chunkFile(filePath: string, pkg: string): RVFChunk[] {
  const raw    = fs.readFileSync(filePath, "utf-8");
  const lines  = raw.split("\n");
  const chunks: RVFChunk[] = [];
  const relFile = path.relative(OPENSRC_DIR, filePath);

  for (let i = 0; i < lines.length; i += CHUNK_SIZE - OVERLAP) {
    const slice   = lines.slice(i, i + CHUNK_SIZE).join("\n");
    const sha     = crypto.createHash("sha1").update(slice).digest("hex").slice(0, 8);
    const idx     = Math.floor(i / (CHUNK_SIZE - OVERLAP));
    const id      = `${pkg}::${relFile}::${idx}`;

    chunks.push({
      id,
      pkg,
      file: relFile,
      chunk_index: idx,
      content: slice,
      tokens: Math.ceil(slice.length / 4),
      sha,
    });

    if (i + CHUNK_SIZE >= lines.length) break;
  }

  return chunks;
}

// ── Upsert ─────────────────────────────────────────────────────────────

function upsertChunks(db: Database.Database, chunks: RVFChunk[]) {
  const insert = db.prepare(`
    INSERT OR REPLACE INTO rvf_chunks
      (id, pkg, file, chunk_index, content, tokens, sha, indexed_at)
    VALUES
      (@id, @pkg, @file, @chunk_index, @content, @tokens, @sha, @indexed_at)
  `);

  const deleteFTS = db.prepare(`DELETE FROM rvf_fts WHERE id = @id`);
  const insertFTS = db.prepare(`
    INSERT INTO rvf_fts (id, pkg, file, content)
    VALUES (@id, @pkg, @file, @content)
  `);

  const now = Date.now();
  const tx  = db.transaction((rows: RVFChunk[]) => {
    for (const row of rows) {
      insert.run({ ...row, indexed_at: now });
      deleteFTS.run({ id: row.id });
      insertFTS.run({ id: row.id, pkg: row.pkg, file: row.file, content: row.content });
    }
  });

  tx(chunks);
}

// ── Main ───────────────────────────────────────────────────────────────

async function main() {
  if (!fs.existsSync(OPENSRC_DIR)) {
    console.error("  opensrc/ not found -- run `mise run fetch-all` first");
    process.exit(1);
  }

  const db = new Database(DB_PATH);
  initDB(db);

  // Discover packages from sources.json or directory scan
  let pkgs: string[] = [];
  const sourcesPath = path.join(OPENSRC_DIR, "sources.json");
  if (fs.existsSync(sourcesPath)) {
    const idx: SourceIndex = JSON.parse(fs.readFileSync(sourcesPath, "utf-8"));
    pkgs = idx.sources.map((s) => s.name);
  } else {
    pkgs = fs.readdirSync(OPENSRC_DIR).filter((d) =>
      fs.statSync(path.join(OPENSRC_DIR, d)).isDirectory()
    );
  }

  console.log(`\nIndexing ${pkgs.length} package(s) into AgentDB RVF store\n`);

  let totalChunks = 0;
  for (const pkg of pkgs) {
    const pkgDir = path.join(OPENSRC_DIR, pkg);
    const pattern = `${pkgDir}/**/*.{${EXTS.join(",")}}`;
    const files   = await fg(pattern, { ignore: ["**/node_modules/**"] });

    const chunks: RVFChunk[] = [];
    for (const f of files) {
      try {
        chunks.push(...chunkFile(f, pkg));
      } catch { /* binary / unreadable */ }
    }

    upsertChunks(db, chunks);
    console.log(`  ${pkg.padEnd(30)} ${files.length} files -> ${chunks.length} chunks`);
    totalChunks += chunks.length;
  }

  // Emit RVF manifest
  const manifest = {
    format: "rvf-1.0",
    db: DB_PATH,
    packages: pkgs,
    total_chunks: totalChunks,
    indexed_at: new Date().toISOString(),
  };
  fs.writeFileSync("opensrc/rvf-manifest.json", JSON.stringify(manifest, null, 2));

  console.log(`\nDone -- ${totalChunks} RVF chunks indexed`);
  console.log(`    AgentDB: ${DB_PATH}`);
  console.log(`    Manifest: opensrc/rvf-manifest.json\n`);
  db.close();
}

main().catch(console.error);
