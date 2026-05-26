import Database from "better-sqlite3";
import path from "path";
import { mkdirSync } from "fs";

// In production (Railway) mount a volume at DATABASE_PATH so the DB survives
// redeploys. In dev, fall back to cwd/data.db.
// Lazy singleton: do NOT open the DB at module load time, because the build
// step on Railway imports this module before the runtime volume is mounted.
let _db: Database.Database | null = null;

function getDb(): Database.Database {
  if (_db) return _db;
  const dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data.db");
  mkdirSync(path.dirname(dbPath), { recursive: true });
  _db = new Database(dbPath);
  _db.pragma("journal_mode = WAL");
  _db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      skill TEXT NOT NULL DEFAULT 'unknown' CHECK(skill IN ('unknown', 'knowledge', 'analyze', 'analyze_competitor')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      cost REAL,
      duration_ms INTEGER,
      files_read TEXT,
      tools_used TEXT,
      tokens INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      report_markdown TEXT NOT NULL,
      competitor_url TEXT,
      competitor_report_markdown TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS analysis_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url_normalized TEXT NOT NULL UNIQUE,
      report_markdown TEXT NOT NULL,
      cached_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_cache_url ON analysis_cache(url_normalized);
  `);
  return _db;
}

export type Skill = "unknown" | "knowledge" | "analyze" | "analyze_competitor";
export type MessageRole = "user" | "assistant";

export interface Conversation {
  id: number;
  title: string;
  skill: Skill;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: number;
  conversation_id: number;
  role: MessageRole;
  content: string;
  cost: number | null;
  duration_ms: number | null;
  files_read: string | null;
  tools_used: string | null;
  tokens: number | null;
  created_at: string;
}

export interface Report {
  id: number;
  conversation_id: number;
  url: string;
  report_markdown: string;
  competitor_url: string | null;
  competitor_report_markdown: string | null;
  created_at: string;
}

// ---------- Conversations ----------

export function createConversation(title: string, skill: Skill = "unknown"): Conversation {
  const db = getDb();
  const stmt = db.prepare("INSERT INTO conversations (title, skill) VALUES (?, ?)");
  const result = stmt.run(title, skill);
  return db
    .prepare("SELECT * FROM conversations WHERE id = ?")
    .get(result.lastInsertRowid) as Conversation;
}

export function listConversations(): Conversation[] {
  return getDb()
    .prepare("SELECT * FROM conversations ORDER BY updated_at DESC")
    .all() as Conversation[];
}

export function getConversation(id: number): Conversation | null {
  const row = getDb()
    .prepare("SELECT * FROM conversations WHERE id = ?")
    .get(id) as Conversation | undefined;
  return row ?? null;
}

export function updateConversationSkill(id: number, skill: Skill): void {
  getDb().prepare("UPDATE conversations SET skill = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
    skill,
    id
  );
}

export function updateConversationTitle(id: number, title: string): void {
  getDb().prepare("UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
    title,
    id
  );
}

// ---------- Messages ----------

export interface MessageMetadata {
  cost?: number;
  duration_ms?: number;
  files_read?: string[];
  tools_used?: string[];
  tokens?: number;
}

export function addMessage(
  conversationId: number,
  role: MessageRole,
  content: string,
  metadata?: MessageMetadata
): number {
  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO messages (conversation_id, role, content, cost, duration_ms, files_read, tools_used, tokens)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const result = stmt.run(
    conversationId,
    role,
    content,
    metadata?.cost ?? null,
    metadata?.duration_ms ?? null,
    metadata?.files_read ? JSON.stringify(metadata.files_read) : null,
    metadata?.tools_used ? JSON.stringify(metadata.tools_used) : null,
    metadata?.tokens ?? null
  );
  db.prepare("UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
    conversationId
  );
  return Number(result.lastInsertRowid);
}

export function listMessages(conversationId: number): Message[] {
  return getDb()
    .prepare("SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, id ASC")
    .all(conversationId) as Message[];
}

export function getRecentMessages(conversationId: number, limit = 5): Message[] {
  return (
    getDb()
      .prepare(
        `SELECT * FROM messages WHERE conversation_id = ?
         ORDER BY created_at DESC, id DESC LIMIT ?`
      )
      .all(conversationId, limit) as Message[]
  ).reverse();
}

// ---------- Reports ----------

export function saveReport(
  conversationId: number,
  url: string,
  reportMarkdown: string,
  competitorUrl?: string,
  competitorReportMarkdown?: string
): number {
  const stmt = getDb().prepare(
    `INSERT INTO reports (conversation_id, url, report_markdown, competitor_url, competitor_report_markdown)
     VALUES (?, ?, ?, ?, ?)`
  );
  const result = stmt.run(
    conversationId,
    url,
    reportMarkdown,
    competitorUrl ?? null,
    competitorReportMarkdown ?? null
  );
  return Number(result.lastInsertRowid);
}

export function getReportByConversation(conversationId: number): Report | null {
  const row = getDb()
    .prepare("SELECT * FROM reports WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(conversationId) as Report | undefined;
  return row ?? null;
}

// ---------- Cache (24h TTL) ----------

const CACHE_TTL_SECONDS = 86400;

export function normalizeUrl(url: string): string {
  let u = url.trim().toLowerCase();
  if (u.startsWith("http://")) u = u.slice(7);
  else if (u.startsWith("https://")) u = u.slice(8);
  if (u.startsWith("www.")) u = u.slice(4);
  return u.replace(/\/$/, "");
}

export function cacheGet(url: string): string | null {
  const key = normalizeUrl(url);
  const row = getDb()
    .prepare(
      `SELECT report_markdown,
              (strftime('%s', 'now') - strftime('%s', cached_at)) AS age_seconds
       FROM analysis_cache
       WHERE url_normalized = ?`
    )
    .get(key) as { report_markdown: string; age_seconds: number } | undefined;
  if (row && row.age_seconds < CACHE_TTL_SECONDS) {
    return row.report_markdown;
  }
  return null;
}

export function cacheSet(url: string, reportMarkdown: string): void {
  const key = normalizeUrl(url);
  getDb().prepare(
    `INSERT INTO analysis_cache (url_normalized, report_markdown, cached_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(url_normalized) DO UPDATE SET
       report_markdown = excluded.report_markdown,
       cached_at = CURRENT_TIMESTAMP`
  ).run(key, reportMarkdown);
}
