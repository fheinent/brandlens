"use client";

import { Button } from "@/components/ui/button";
import type { Message } from "@/lib/db";

const PROD_EMAIL_DISABLED = process.env.NEXT_PUBLIC_BRANDLENS_ENV === "production";

function extractSourceUrl(report: string): string | null {
  const match =
    report.match(/Scraped:\s*(https?:\/\/[^\s)]+)/i) ??
    report.match(/Fuente scrapeada:\s*(https?:\/\/[^\s)]+)/i) ??
    report.match(/Source(?:s)?:\s*(https?:\/\/[^\s)]+)/i) ??
    report.match(/Brand URL:\s*(https?:\/\/[^\s)]+)/i);
  return match ? match[1] : null;
}

export function ReportCard({ message }: { message: Message }) {
  const sourceUrl = extractSourceUrl(message.content);

  return (
    <div className="mt-6 flex flex-col items-center gap-3">
      {sourceUrl && (
        <p className="text-[11px] text-muted-foreground">
          Report based on{" "}
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-muted-foreground/40 underline-offset-2 hover:decoration-foreground"
          >
            {sourceUrl}
          </a>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          variant="default"
          size="default"
          disabled
          title="PDF export ships in M8"
        >
          Download PDF
        </Button>
        <Button
          variant="outline"
          size="default"
          disabled
          title={
            PROD_EMAIL_DISABLED
              ? "Email is disabled in production for privacy"
              : "Email delivery ships in M8"
          }
        >
          Send by email
        </Button>
      </div>
    </div>
  );
}
