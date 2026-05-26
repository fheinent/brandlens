// Temporary endpoint for diagnosing Railway deploy issues. Remove before
// making the repo public.
import { NextResponse } from "next/server";
import { existsSync, readdirSync, statSync } from "fs";
import { resolve } from "path";
import { spawnSync } from "child_process";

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

  // List the linux-x64 binary package contents and try to exec the claude binary
  try {
    const linuxPkg = resolve(process.cwd(), "node_modules/@anthropic-ai/claude-agent-sdk-linux-x64");
    if (existsSync(linuxPkg)) {
      const entries = readdirSync(linuxPkg).map((f) => {
        const p = resolve(linuxPkg, f);
        const s = statSync(p);
        return { name: f, size: s.size, mode: (s.mode & 0o777).toString(8), is_dir: s.isDirectory() };
      });
      checks.linux_pkg_contents = entries;

      // Try to spawn the binary with --version or --help
      const candidates = entries
        .filter((e) => !e.is_dir && (e.name === "claude" || e.name.includes("claude")))
        .map((e) => resolve(linuxPkg, e.name));
      checks.binary_candidates = candidates;

      for (const bin of candidates) {
        try {
          const out = spawnSync(bin, ["--version"], { timeout: 5000, encoding: "utf-8" });
          checks[`exec_${bin.split("/").pop()}_version`] = {
            status: out.status,
            signal: out.signal,
            stdout: out.stdout?.slice(0, 500),
            stderr: out.stderr?.slice(0, 1000),
            error: out.error?.message,
          };

          // Reproduce the SDK call shape with --debug-to-stderr to capture real failure
          const reproOut = spawnSync(
            bin,
            [
              "--print",
              "--input-format", "stream-json",
              "--output-format", "stream-json",
              "--debug-to-stderr",
              "--allow-dangerously-skip-permissions",
            ],
            {
              timeout: 8000,
              encoding: "utf-8",
              input: JSON.stringify({
                type: "user",
                message: { role: "user", content: "ping" },
              }) + "\n",
              env: {
                ...process.env,
                HOME: "/tmp",
              },
            }
          );
          checks[`exec_${bin.split("/").pop()}_repro`] = {
            status: reproOut.status,
            signal: reproOut.signal,
            stdout: reproOut.stdout?.slice(0, 2000),
            stderr: reproOut.stderr?.slice(0, 4000),
            error: reproOut.error?.message,
          };
        } catch (e) {
          checks[`exec_${bin.split("/").pop()}_error`] = (e as Error).message;
        }
      }
    }
  } catch (e) {
    checks.linux_pkg_exec_error = (e as Error).message;
  }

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
