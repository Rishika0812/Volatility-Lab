import { NextRequest, NextResponse } from "next/server";
import results from "@/data/results.json";

const C_NORMAL = Math.sqrt(2.0 / Math.PI);

type ParamEntry = { name: string; estimate: number };
type ModelData = { params: ParamEntry[]; converged: boolean; error?: string };

function paramMap(model: ModelData): Record<string, number> {
  return Object.fromEntries(model.params.map((p) => [p.name, p.estimate]));
}

function simulateShock(garch: ModelData, egarch: ModelData, k: number, horizon = 40, kmax = 5.0) {
  const g = paramMap(garch);
  const e = paramMap(egarch);
  const a = g["alpha[1]"];
  const b = g["beta[1]"];
  const w = g["omega"];
  if (a + b >= 1) {
    throw new Error("GARCH alpha+beta >= 1: unconditional variance undefined; simulation not available.");
  }
  const s2 = w / (1 - a - b);

  const we = e["omega"];
  const ae = e["alpha[1]"];
  const ge = e["gamma[1]"];
  const be = e["beta[1]"];
  if (Math.abs(be) >= 1) {
    throw new Error("EGARCH |beta| >= 1: no steady state; simulation not available.");
  }
  const Lstar = we / (1 - be);

  const garchPath = (kk: number) => {
    let v = s2 * (1 + a * (kk * kk - 1));
    const out: number[] = [];
    for (let i = 0; i < horizon; i++) {
      out.push(v);
      v = w + (a + b) * v;
    }
    return out;
  };

  const egarchPath = (kk: number, sign: 1 | -1) => {
    let L = we + be * Lstar + ae * (Math.abs(kk) - C_NORMAL) + ge * sign * Math.abs(kk);
    const out: number[] = [];
    for (let i = 0; i < horizon; i++) {
      out.push(Math.exp(L));
      L = we + be * L;
    }
    return out;
  };

  const packPath = (v: number[], base: number) => ({
    variance: v,
    vol: v.map((x) => Math.sqrt(x)),
    pct_change_variance: v.map((x) => (x / base - 1) * 100),
  });

  const gp = garchPath(k);
  const gn = garchPath(k);
  const ep = egarchPath(k, 1);
  const en = egarchPath(k, -1);
  const ebase = Math.exp(Lstar);
  const ks = Array.from({ length: 21 }, (_, i) => (i * kmax) / 20);

  return {
    disclaimer: "Model-implied experiment from estimated parameters. Not a market forecast.",
    k,
    horizon,
    reference: {
      garch_baseline_variance: s2,
      garch_baseline_vol: Math.sqrt(s2),
      egarch_baseline_variance: ebase,
      egarch_baseline_vol: Math.sqrt(ebase),
    },
    params: {
      garch: { omega: w, alpha: a, beta: b },
      egarch: { omega: we, alpha: ae, gamma: ge, beta: be, E_abs_z: C_NORMAL },
    },
    initial_shock: { standardised: k, return_pct: k * Math.sqrt(s2) },
    garch: { positive: packPath(gp, s2), negative: packPath(gn, s2) },
    egarch: { positive: packPath(ep, ebase), negative: packPath(en, ebase) },
    impact_day1: {
      garch_pos_vol: Math.sqrt(gp[0]),
      garch_neg_vol: Math.sqrt(gn[0]),
      egarch_pos_vol: Math.sqrt(ep[0]),
      egarch_neg_vol: Math.sqrt(en[0]),
      egarch_pos_pct_var: (ep[0] / ebase - 1) * 100,
      egarch_neg_pct_var: (en[0] / ebase - 1) * 100,
      garch_pct_var: (gp[0] / s2 - 1) * 100,
      egarch_neg_minus_pos_pct_var: ((en[0] - ep[0]) / ebase) * 100,
      egarch_var_ratio_neg_over_pos: en[0] / ep[0],
    },
    surface: {
      ks,
      egarch_positive: ks.map((x) => egarchPath(x, 1).map((v) => Math.sqrt(v))),
      egarch_negative: ks.map((x) => egarchPath(x, -1).map((v) => Math.sqrt(v))),
      garch: ks.map((x) => garchPath(x).map((v) => Math.sqrt(v))),
    },
  };
}

export async function POST(req: NextRequest) {
  let body: { k?: number; horizon?: number; dist?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ detail: "Invalid JSON body" }, { status: 400 });
  }

  const k = Number(body.k ?? 2.0);
  const horizon = Number(body.horizon ?? 40);
  const dist = body.dist ?? "normal";

  if (!(k > 0 && k <= 8) || !(horizon >= 5 && horizon <= 250) || (dist !== "normal" && dist !== "t")) {
    return NextResponse.json({ detail: "k in (0,8], horizon in [5,250], dist in {normal,t}" }, { status: 422 });
  }

  const fullModels = (results as any).models.full.models;
  const g = fullModels[`GARCH_${dist}`] as ModelData;
  const e = fullModels[`EGARCH_${dist}`] as ModelData;
  if (!g || !e || g.error || e.error) {
    return NextResponse.json({ detail: "Required model did not estimate" }, { status: 422 });
  }

  try {
    const out = simulateShock(g, e, k, horizon);
    return NextResponse.json({
      ...out,
      dist,
      converged: { garch: g.converged, egarch: e.converged },
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err?.message ?? "Simulation failed" }, { status: 422 });
  }
}

export async function GET() {
  return NextResponse.json((results as any).default_simulation);
}
