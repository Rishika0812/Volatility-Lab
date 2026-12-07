import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      detail:
        "Live CSV upload and econometric re-estimation require the Python FastAPI backend (set BACKEND_URL). This deployment is serving the pre-computed 2015–2025 Nifty 50 dataset.",
    },
    { status: 501 }
  );
}
