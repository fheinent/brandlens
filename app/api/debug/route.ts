// Temporary endpoint for diagnosing Railway deploy issues. Remove before
// making the repo public.
import { NextResponse } from "next/server";
import { existsSync, readdirSync, statSync } from "fs";
import { resolve } from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, unknown> = {};

  try {
    const anthropicDir = resolve(process.cwd(), "node_modules/@anthropic-ai");
    checks.anthropic_dir_exists = existsSync(anthropicDir);
    if (checks.anthropic_dir_exists) {
      checks.anthropic_dir_listing = readdirSync(anthropicDir);
    }
  } catch (e) {
    checks.anthropic_dir_error = (e as Error).message;
  }

  try {
    const sdkDir = resolve(process.cwd(), "node_modules/@anthropic-ai/claude-agent-sdk");
    checks.sdk_dir_exists = existsSync(sdkDir);
    if (checks.sdk_dir_exists) {
      checks.sdk_dir_listing = readdirSync(sdkDir);
    }
  } catch (e) {
    checks.sdk_dir_error = (e as Error).message;
  }

  // Check for the linux-x64 binary package
  const platformPkgs = [
    "claude-agent-sdk-linux-x64",
    "claude-agent-sdk-linux-arm64",
    "claude-agent-sdk-linux-x64-musl",
    "claude-agent-sdk-linux-arm64-musl",
  ];
  checks.platform_packages = platformPkgs.map((p) => {
    const dir = resolve(process.cwd(), "node_modules/@anthropic-ai", p);
    const exists = existsSync(dir);
    let bin = false;
    if (exists) {
      try {
        const files = readdirSync(dir);
        bin = files.some((f) => f.includes("claude") || f.endsWith(".node"));
      } catch {}
    }
    return { pkg: p, exists, has_binary_files: bin };
  });

  // Check the agent dir we point cwd at
  try {
    const agentDir = resolve(process.cwd(), ".claude/agents/brandlens-analyst");
    checks.agent_dir_exists = existsSync(agentDir);
    if (checks.agent_dir_exists) {
      checks.agent_dir_listing = readdirSync(agentDir);
    }
  } catch (e) {
    checks.agent_dir_error = (e as Error).message;
  }

  // Process and env info
  checks.process = {
    platform: process.platform,
    arch: process.arch,
    node_version: process.version,
    cwd: process.cwd(),
  };
  checks.env_keys_present = {
    ANTHROPIC_API_KEY: !!process.env.ANTHROPIC_API_KEY,
    FIRECRAWL_API_KEY: !!process.env.FIRECRAWL_API_KEY,
    EXA_API_KEY: !!process.env.EXA_API_KEY,
    BRANDLENS_ENV: process.env.BRANDLENS_ENV,
    DATABASE_PATH: process.env.DATABASE_PATH,
  };

  // Database file existence
  try {
    const dbPath = process.env.DATABASE_PATH ?? resolve(process.cwd(), "data.db");
    const parentDir = resolve(dbPath, "..");
    checks.db = {
      path: dbPath,
      parent_exists: existsSync(parentDir),
      file_exists: existsSync(dbPath),
    };
    if (existsSync(parentDir)) {
      checks.db_parent_listing = readdirSync(parentDir);
    }
  } catch (e) {
    checks.db_error = (e as Error).message;
  }

  return NextResponse.json(checks, { status: 200 });
}
