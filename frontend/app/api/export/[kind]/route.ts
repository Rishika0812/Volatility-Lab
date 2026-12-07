import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const EXCEL_FILE = "Asymmetric_Volatility_Research_Results.xlsx";
const EXCEL_MEDIA = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function readExcel(): Buffer | null {
  const candidates = [
    path.join(process.cwd(), "data", EXCEL_FILE),
    path.join(process.cwd(), "public", "data", EXCEL_FILE),
    path.join(process.cwd(), "frontend", "data", EXCEL_FILE),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return fs.readFileSync(p);
  }
  return null;
}

export async function GET(req: NextRequest, { params }: { params: { kind: string } }) {
  if (params.kind !== "excel") {
    return NextResponse.json({ detail: "Only the full Excel workbook export is available." }, { status: 404 });
  }

  let body = readExcel();
  if (!body) {
    try {
      const staticRes = await fetch(new URL(`/data/${EXCEL_FILE}`, req.url));
      if (staticRes.ok) {
        body = Buffer.from(await staticRes.arrayBuffer());
      }
    } catch {
      // Fallback handled below
    }
  }

  if (!body) {
    return NextResponse.redirect(new URL(`/data/${EXCEL_FILE}`, req.url));
  }

  return new NextResponse(new Uint8Array(body), {
    status: 200,
    headers: {
      "Content-Type": EXCEL_MEDIA,
      "Content-Length": String(body.byteLength),
      "Content-Disposition": `attachment; filename="${EXCEL_FILE}"`,
      "Cache-Control": "no-store",
    },
  });
}
