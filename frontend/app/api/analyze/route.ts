import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      detail:
        "Live pipeline re-estimation requires the Python FastAPI backend (set BACKEND_URL). This deployment is serving the pre-computed 2015–2025 Nifty 50 dataset.",
    },
    { status: 501 }
  );
}
