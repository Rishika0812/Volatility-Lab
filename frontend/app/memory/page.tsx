"use client";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge, Eq, Gate, Interpret, PageHeader, Panel, Stat, Table } from "@/components/ui";
import { LineC } from "@/components/charts";
import { f, pv } from "@/lib/api";

const hlFmt = (v: number | null | undefined, nearUnitRoot?: boolean) => {
  if (nearUnitRoot || v === null || v === undefined || v > 10000) return "∞ (near unit root)";
  return `${v.toFixed(1)} d`;
};

export default function Page() {
  return (
    <>
      <PageHeader scene="memory" kicker="Page 8 · Shock memory & persistence" title="Do volatility shocks have memory?">
        Testing whether Nifty 50 volatility shocks fade quickly or persist for weeks and months—and whether negative shocks linger longer than positive shocks.
      </PageHeader>
      <Gate>
        {({ R }) => {
          const sm = R.shock_memory;
          if (!sm) {
            return <Interpret tone="warn">Shock memory diagnostics are not present in this results bundle. Run the backend pipeline to populate them.</Interpret>;
          }

          const acf = sm.acf_decay;
          const acfData = acf.lags.map((lag: number, i: number) => ({
            lag,
            ret: acf.series.returns.acf[i],
            abs: acf.series.abs_returns.acf[i],
            sq: acf.series.squared_returns.acf[i],
          }));

          const hurstAbs = sm.hurst_and_lo_rs.abs_returns;
          const hurstSq = sm.hurst_and_lo_rs.squared_returns;
          const hurstRet = sm.hurst_and_lo_rs.returns;
          const gphAbs = sm.gph_fractional_d.abs_returns.m05;
          const gphLogSq = sm.gph_fractional_d.log_sq_returns.m05;
          const loAbs10 = hurstAbs.lo_rs.find((x: any) => x.q === 10);
          const dur2N = sm.asymmetric_duration.find((x: any) => x.dist === "normal" && Math.abs(x.k - 2) < 1e-6);
          const gFullN = sm.model_memory.find((x: any) => x.period_key === "full" && x.model === "GARCH_normal");
          const eFullN = sm.model_memory.find((x: any) => x.period_key === "full" && x.model === "EGARCH_normal");

          const rollMem = (sm.rolling_memory ?? []).filter((x: any) => x.half_life_days !== null && x.half_life_days < 200);

          const empRows = [
            ["returns", "Daily log returns r(t)"],
            ["abs_returns", "Absolute returns |r(t)|"],
            ["squared_returns", "Squared demeaned returns ε²(t)"],
          ].map(([k, label]) => {
            const hl = sm.hurst_and_lo_rs[k];
            const lo10 = hl.lo_rs.find((x: any) => x.q === 10);
            const loAnd = hl.lo_rs[hl.lo_rs.length - 1];
            const gp = sm.gph_fractional_d[k]?.m05;
            const ac = acf.series[k];
            return [
              label,
              f(ac.lag1, 3),
              f(ac.lag20, 3),
              f(ac.lag60, 3),
              `${ac.sig_lags_over_60}/60`,
              f(hl.hurst_rs.hurst, 3),
              `${f(lo10?.v_stat, 3)}${lo10?.reject_short_memory_1pct_upper ? "**" : lo10?.reject_short_memory_5pct_upper ? "*" : ""}`,
              `${f(loAnd?.v_stat, 3)} (q=${hl.lo_andrews_q})`,
              gp ? `${f(gp.d, 3)} (${pv(gp.p_value)})` : "—",
            ];
          });

          const gphRows = Object.values(sm.gph_fractional_d).map((item: any) => [
            item.label,
            f(item.m05.d, 4),
            f(item.m05.se_asymp, 4),
            f(item.m05.t_asymp, 2),
            pv(item.m05.p_value),
            f(item.m06.d, 4),
            pv(item.m06.p_value),
            <Badge key={item.label} ok={item.m05.stationary_long_memory}>
              {item.m05.stationary_long_memory ? "0 < d < 0.5 (long memory)" : "check"}
            </Badge>,
          ]);

          return (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                <Stat label="|r(t)| Hurst H" value={f(hurstAbs.hurst_rs.hurst, 3)} tone="volt" sub="H > 0.5 ⇒ persistent" />
                <Stat
                  label="Lo's V₁₀ on |r(t)|"
                  value={f(loAbs10?.v_stat, 3)}
                  tone={loAbs10?.reject_short_memory_1pct_upper ? "bear" : "volt"}
                  sub={loAbs10?.reject_short_memory_1pct_upper ? "rejects short memory (1%)" : "crit 5% = 1.747"}
                />
                <Stat label="GPH d on |r(t)|" value={f(gphAbs.d, 3)} tone="volt" sub={`p = ${pv(gphAbs.p_value)} (m=52)`} />
                <Stat label="GPH d on ln(ε²)" value={f(gphLogSq.d, 3)} tone="volt" sub={`p = ${pv(gphLogSq.p_value)}`} />
                <Stat label="GARCH half-life" value={hlFmt(gFullN?.half_life)} sub={`α+β = ${f(gFullN?.persistence, 4)}`} />
                <Stat
                  label="−2σ vs +2σ (>+5% var)"
                  value={dur2N ? `${dur2N.egarch_neg_days_above_5pct}d vs ${dur2N.egarch_pos_days_above_5pct}d` : "—"}
                  tone="bear"
                  sub={`EGARCH β = ${f(eFullN?.persistence, 4)}`}
                />
              </div>

              <Panel title="Two dimensions of shock memory: persistence vs long-range dependence">
                <Eq>{"Short-memory decay (GARCH):  E[σ²(t+h) − σ̄²] = (α + β)^(h−1) · [σ²(t+1) − σ̄²],   half-life = ln(0.5) / ln(α + β)\nLong-memory test (GPH / Lo):  0 < d < 0.5  or  H > 0.5, V_q > 1.747  ⇒  hyperbolic ACF decay  ρ(k) ~ c·k^(2d−1)"}</Eq>
                <div className="mt-3 grid gap-3 text-sm md:grid-cols-3">
                  <Interpret tone="good">
                    <b>1. Mean returns have no memory:</b> r(t) has Hurst H = {f(hurstRet.hurst_rs.hurst, 3)} and Lo&apos;s V₁₀ = {f(hurstRet.lo_rs.find((x: any) => x.q === 10)?.v_stat, 3)} (&lt; 1.747), failing to reject short-range independence.
                  </Interpret>
                  <Interpret tone="info">
                    <b>2. Volatility has genuine long memory:</b> |r(t)| remains significantly autocorrelated across {acf.series.abs_returns.sig_lags_over_60} of 60 lags, with Hurst H = {f(hurstAbs.hurst_rs.hurst, 3)}, Lo&apos;s V₁₀ = {f(loAbs10?.v_stat, 3)} (p &lt; 0.01), and GPH d = {f(gphAbs.d, 3)}.
                  </Interpret>
                  <Interpret tone="warn">
                    <b>3. Asymmetry prolongs bad-news memory:</b> Because γ = −0.0975 &lt; 0, a −2σ shock raises day-1 variance by +{f(dur2N?.day1_egarch_neg_pct, 1)}% and stays &gt;+5% above baseline for <b>{dur2N?.egarch_neg_days_above_5pct} trading days</b> (~3 months), versus <b>{dur2N?.egarch_pos_days_above_5pct} days</b> for +2σ.
                  </Interpret>
                </div>
              </Panel>

              <Panel title="Empirical ACF decay across 60 trading days (approx. 1 quarter)">
                <div className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={acfData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="#ffffff10" />
                      <XAxis dataKey="lag" stroke="#6f7fa8" fontSize={11} />
                      <YAxis stroke="#6f7fa8" fontSize={11} width={44} />
                      <Tooltip contentStyle={{ background: "#070a18", border: "1px solid #2a3a6a" }} formatter={(v: number) => v.toFixed(4)} />
                      <Legend />
                      <ReferenceLine y={acf.ci95} stroke="#ffb454" strokeDasharray="4 3" label={{ value: "+95% band", fill: "#ffb454", fontSize: 10 }} />
                      <ReferenceLine y={-acf.ci95} stroke="#ffb454" strokeDasharray="4 3" />
                      <ReferenceLine y={0} stroke="#ffffff22" />
                      <Line type="monotone" dataKey="abs" name="|r(t)| (volatility magnitude)" stroke="#9b5cff" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="sq" name="ε²(t) (variance proxy)" stroke="#ff5b7a" strokeWidth={2} dot={false} isAnimationActive={false} />
                      <Line type="monotone" dataKey="ret" name="r(t) (mean returns)" stroke="#4f8bff" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-xs text-silver/60">
                  Returns r(t) fluctuate near zero immediately after lag 1, whereas |r(t)| (ACF₁ = {f(acf.series.abs_returns.lag1, 3)}, ACF₂₀ = {f(acf.series.abs_returns.lag20, 3)}, ACF₆₀ = {f(acf.series.abs_returns.lag60, 3)}) and ε²(t) decay slowly over months—the empirical hallmark of volatility memory.
                </p>
              </Panel>

              <Panel title="Model-free long-memory tests (ACF decay, Hurst R/S, Lo 1991 modified R/S, GPH)">
                <Table
                  head={["Series", "ACF(1)", "ACF(20)", "ACF(60)", "Sig. lags", "Hurst H", "Lo V₁₀", "Lo V(q*)", "GPH d (p)"]}
                  rows={empRows}
                />
                <p className="mt-2 text-xs text-silver/60">
                  Lo (1991) upper-tail critical values: 5% = 1.747 (*), 1% = 2.098 (**). Under short-range dependence, Lo&apos;s Vq removes short-lag autocorrelation via Newey–West HAC variance; rejection confirms persistent long-range dependence beyond simple short-lag clustering.
                </p>
              </Panel>

              <div className="grid gap-5 lg:grid-cols-2">
                <Panel title="GPH (1983) fractional integration d across bandwidths">
                  <Table
                    head={["Proxy", "d (m=T^0.5)", "SE", "t", "p-val", "d (m=T^0.6)", "p-val", "Classification"]}
                    rows={gphRows}
                  />
                  <p className="mt-2 text-xs text-silver/60">
                    Values 0 &lt; d &lt; 0.5 indicate covariance-stationary long memory (hyperbolic impulse decay rather than unit-root non-stationarity).
                  </p>
                </Panel>

                <Panel title="120-day variance impulse decay after ±2σ shock (EGARCH vs GARCH, normal)">
                  <LineC
                    data={sm.impulse_decay_2sd}
                    x="day"
                    lines={[
                      { key: "egarch_neg_pct", name: "EGARCH −2σ (% above steady state)", color: "#ff5b7a", width: 2.5 },
                      { key: "garch_pct", name: "GARCH ±2σ (symmetric)", color: "#4f8bff", dash: "5 4" },
                      { key: "egarch_pos_pct", name: "EGARCH +2σ (% above steady state)", color: "#2fd18b", width: 2 },
                    ]}
                    yFmt={(v) => `${v.toFixed(0)}%`}
                    height={280}
                  />
                  <p className="mt-2 text-xs text-silver/60">
                    Because γ &lt; 0, a negative shock enters on a much higher volatility trajectory and decays slowly toward baseline over 2–4 months.
                  </p>
                </Panel>
              </div>

              <Panel title="Asymmetric shock duration: how long ±k sd shocks keep variance elevated">
                <Table
                  head={["Dist.", "Shock ±k", "Day-1 GARCH", "Day-1 EGARCH +", "Day-1 EGARCH −", "Days >+10% (G / + / −)", "Days >+5% (G / + / −)", "Days >+1% (G / + / −)", "60d excess var (− ÷ +)"]}
                  rows={sm.asymmetric_duration.map((x: any) => [
                    x.dist === "t" ? "Student-t" : "Normal",
                    `±${x.k.toFixed(0)} sd`,
                    `${f(x.day1_garch_pct, 1)}%`,
                    `${f(x.day1_egarch_pos_pct, 1)}%`,
                    `${f(x.day1_egarch_neg_pct, 1)}%`,
                    `${x.garch_days_above_10pct} / ${x.egarch_pos_days_above_10pct} / ${x.egarch_neg_days_above_10pct}`,
                    `${x.garch_days_above_5pct} / ${x.egarch_pos_days_above_5pct} / ${x.egarch_neg_days_above_5pct}`,
                    `${x.garch_days_above_1pct} / ${x.egarch_pos_days_above_1pct} / ${x.egarch_neg_days_above_1pct}`,
                    x.cum_excess_ratio_neg_over_pos ? `${f(x.cum_excess_ratio_neg_over_pos, 1)}×` : "∞ (+≤0%)",
                  ])}
                />
              </Panel>

              <div className="grid gap-5 lg:grid-cols-2">
                <Panel title="Model-implied decay horizons across regimes (normal & Student-t)">
                  <Table
                    head={["Period", "Model", "Persistence φ", "Half-life (50%)", "90% decay", "95% decay", "99% decay"]}
                    rows={sm.model_memory.map((m: any) => [
                      m.period.split(" (")[0],
                      m.model.replace("_", " "),
                      f(m.persistence, 4),
                      hlFmt(m.half_life, m.near_unit_root),
                      hlFmt(m.decay_90, m.near_unit_root),
                      hlFmt(m.decay_95, m.near_unit_root),
                      hlFmt(m.decay_99, m.near_unit_root),
                    ])}
                  />
                </Panel>

                <Panel title="Time-varying shock half-life (504-day rolling EGARCH, normal)">
                  <LineC
                    data={rollMem}
                    x="date"
                    lines={[{ key: "half_life_days", name: "EGARCH half-life (trading days)", color: "#9b5cff", width: 2 }]}
                    yFmt={(v) => `${v.toFixed(0)}d`}
                    height={280}
                  />
                  <p className="mt-2 text-xs text-silver/60">
                    Each point shows the half-life ln(0.5)/ln(β) from a 2-year rolling EGARCH(1,1) window. Persistence spiked during 2020–2021 before moderating in 2022–2025.
                  </p>
                </Panel>
              </div>

              <Panel title="Ljung–Box Q-statistics at extended lags (10 to 60 trading days)">
                <Table
                  head={["Series", "Q(10)", "p(10)", "Q(20)", "p(20)", "Q(40)", "p(40)", "Q(60)", "p(60)"]}
                  rows={[
                    ["Daily log returns r(t)", "returns"],
                    ["Absolute returns |r(t)|", "abs_returns"],
                    ["Squared demeaned returns ε²(t)", "squared_returns"],
                  ].map(([label, k]) => {
                    const arr = sm.ljung_box_long[k];
                    return [
                      label,
                      f(arr[0].q_stat, 1), pv(arr[0].p_value),
                      f(arr[1].q_stat, 1), pv(arr[1].p_value),
                      f(arr[2].q_stat, 1), pv(arr[2].p_value),
                      f(arr[3].q_stat, 1), pv(arr[3].p_value),
                    ];
                  })}
                />
              </Panel>
            </div>
          );
        }}
      </Gate>
    </>
  );
}
