import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";

const EXPORTS: Record<string, { file: string; media: string; download: string }> = {
  excel: {
    file: "Asymmetric_Volatility_Research_Results.xlsx",
    media: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    download: "Asymmetric_Volatility_Research_Results.xlsx",
  },
  csv: {
    file: "cleaned_primary_sample.csv",
    media: "text/csv; charset=utf-8",
    download: "Nifty50_cleaned_2015_2025.csv",
  },
  "model-results": {
    file: "results.json",
    media: "application/json; charset=utf-8",
    download: "model_results.json",
  },
  report: {
    file: "statistical_report.md",
    media: "text/markdown; charset=utf-8",
    download: "statistical_report.md",
  },
};

export async function GET(_req: Request, { params }: { params: { kind: string } }) {
  const spec = EXPORTS[params.kind];
  if (!spec) {
    return NextResponse.json({ detail: "Unknown export format" }, { status: 404 });
  }

  const filePath = path.join(process.cwd(), "data", spec.file);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ detail: "File not found." }, { status: 404 });
  }

  const body = fs.readFileSync(filePath);
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": spec.media,
      "Content-Disposition": `attachment; filename="${spec.download}"`,
    },
  });
}
