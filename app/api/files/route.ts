import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const runtime = "nodejs";

export async function GET() {
  const docsDir = path.join(
    process.cwd(),
    ".claude",
    "agents",
    "brandlens-analyst",
    "docs"
  );
  try {
    const files = fs
      .readdirSync(docsDir)
      .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
      .sort();
    return NextResponse.json(files);
  } catch {
    return NextResponse.json([]);
  }
}
