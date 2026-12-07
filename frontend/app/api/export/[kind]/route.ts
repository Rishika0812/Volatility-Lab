import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type ExportSpec = {
  file: string;
  media: string;
  download: string;
  read: () => Buffer | null;
};

function readIfExists(paths: string[]): Buffer | null {
  for (const p of paths) {
    if (fs.existsSync(p)) return fs.readFileSync(p);
  }
  return null;
}

const EXPORTS: Record<string, ExportSpec> = {
  excel: {
    file: "Asymmetric_Volatility_Research_Results.xlsx",
    media: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    download: "Asymmetric_Volatility_Research_Results.xlsx",
    read: () =>
      readIfExists([
        path.join(process.cwd(), "data", "Asymmetric_Volatility_Research_Results.xlsx"),
        path.join(process.cwd(), "public", "data", "Asymmetric_Volatility_Research_Results.xlsx"),
        path.join(process.cwd(), "frontend", "data", "Asymmetric_Volatility_Research_Results.xlsx"),
      ]),
  },
  csv: {
    file: "cleaned_primary_sample.csv",
    media: "text/csv; charset=utf-8",
    download: "Nifty50_cleaned_2015_2025.csv",
    read: () =>
      readIfExists([
        path.join(process.cwd(), "data", "cleaned_primary_sample.csv"),
        path.join(process.cwd(), "public", "data", "cleaned_primary_sample.csv"),
        path.join(process.cwd(), "frontend", "data", "cleaned_primary_sample.csv"),
      ]),
  },
  "model-results": {
    file: "results.json",
    media: "application/json; charset=utf-8",
    download: "model_results.json",
    read: () =>
      readIfExists([
        path.join(process.cwd(), "data", "results.json"),
        path.join(process.cwd(), "public", "data", "results.json"),
        path.join(process.cwd(), "frontend", "data", "results.json"),
      ]),
  },
  report: {
    file: "statistical_report.md",
    media: "text/markdown; charset=utf-8",
    download: "statistical_report.md",
    read: () =>
      readIfExists([
        path.join(process.cwd(), "data", "statistical_report.md"),
        path.join(process.cwd(), "public", "data", "statistical_report.md"),
        path.join(process.cwd(), "frontend", "data", "statistical_report.md"),
      ]),
  },
};

export async function GET(req: NextRequest, { params }: { params: { kind: string } }) {
  const spec = EXPORTS[params.kind];
  if (!spec) {
    return NextResponse.json({ detail: "Unknown export format" }, { status: 404 });
  }

  let body = spec.read();
  if (!body) {
    try {
      const staticRes = await fetch(new URL(`/data/${spec.file}`, req.url));
      if (staticRes.ok) {
        body = Buffer.from(await staticRes.arrayBuffer());
      }
    } catch {
      // Fallback handled below
    }
  }

  if (!body) {
    return NextResponse.redirect(new URL(`/data/${spec.file}`, req.url));
  }

  return new NextResponse(new Uint8Array(body), {
    status: 200,
    headers: {
      "Content-Type": spec.media,
      "Content-Length": String(body.byteLength),
      "Content-Disposition": `attachment; filename="${spec.download}"`,
      "Cache-Control": "no-store",
    },
  });
}
