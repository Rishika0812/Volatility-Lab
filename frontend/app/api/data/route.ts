import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type ParsedCsv = { columns: string[]; rows: string[][] };
const csvCache = new Map<string, ParsedCsv>();

function parseCsv(text: string): ParsedCsv {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const [columns = [], ...dataRows] = rows.filter((r) => r.length > 1 || r[0] !== "");
  return { columns, rows: dataRows };
}

async function loadCsv(which: "raw" | "cleaned", reqUrl: string): Promise<ParsedCsv> {
  const key = which === "raw" ? "raw_data.csv" : "cleaned_data.csv";
  const cached = csvCache.get(key);
  if (cached) return cached;

  const candidates =
    which === "raw"
      ? [
          path.join(process.cwd(), "data", "raw_data.csv"),
          path.join(process.cwd(), "public", "data", "raw_data.csv"),
          path.join(process.cwd(), "frontend", "data", "raw_data.csv"),
        ]
      : [
          path.join(process.cwd(), "data", "cleaned_data.csv"),
          path.join(process.cwd(), "public", "data", "cleaned_data.csv"),
          path.join(process.cwd(), "frontend", "data", "cleaned_data.csv"),
        ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  let text: string | null = filePath ? fs.readFileSync(filePath, "utf-8") : null;
  if (!text) {
    const res = await fetch(new URL(`/data/${key}`, reqUrl));
    if (res.ok) text = await res.text();
  }
  if (!text) {
    throw new Error(`Dataset file ${key} not found`);
  }
  const parsed = parseCsv(text);
  csvCache.set(key, parsed);
  return parsed;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const which = sp.get("which") ?? "cleaned";
  if (which !== "raw" && which !== "cleaned" && which !== "excluded") {
    return NextResponse.json({ detail: "which must be raw|cleaned|excluded" }, { status: 422 });
  }

  const q = (sp.get("q") ?? "").trim().toLowerCase();
  const start = sp.get("start");
  const end = sp.get("end");
  const flaggedOnly = sp.get("flagged_only") === "true";
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const rawLimit = Number.parseInt(sp.get("limit") ?? "50", 10) || 50;
  const limit = Math.max(1, Math.min(rawLimit, 500));

  const { columns, rows } = await loadCsv(which === "raw" ? "raw" : "cleaned", req.url);
  const idxSample = columns.indexOf("InPrimarySample");
  const idxDate = columns.indexOf("Date");
  const idxFlags = columns.indexOf("Flags");

  let filtered = rows;
  if (which === "excluded" && idxSample >= 0) {
    filtered = filtered.filter((r) => r[idxSample] === "False");
  } else if (which === "cleaned" && idxSample >= 0) {
    filtered = filtered.filter((r) => r[idxSample] === "True");
  }

  if (which !== "raw") {
    if (start && idxDate >= 0) filtered = filtered.filter((r) => r[idxDate] >= start);
    if (end && idxDate >= 0) filtered = filtered.filter((r) => r[idxDate] <= end);
    if (flaggedOnly && idxFlags >= 0) filtered = filtered.filter((r) => r[idxFlags] !== "");
  }

  if (q) {
    filtered = filtered.filter((r) => r.join(" ").toLowerCase().includes(q));
  }

  const total = filtered.length;
  const startIdx = (page - 1) * limit;
  const paged = filtered.slice(startIdx, startIdx + limit);

  return NextResponse.json({
    total,
    page,
    limit,
    columns,
    rows: paged,
  });
}
