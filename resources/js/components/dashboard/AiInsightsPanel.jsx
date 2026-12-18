import React, { useEffect, useRef, useState } from "react";
import { Sparkles, RefreshCw, Lightbulb, TrendingUp, AlertTriangle, CheckCircle } from "lucide-react";
import api from "../../services/api";

const PERIODS = ["daily", "weekly", "monthly", "yearly", "custom"];
const SECTIONS = [
  { key: "important_findings", title: "Important Findings", icon: Lightbulb, color: "#16233F", soft: "#E9ECF2" },
  { key: "positive_trends", title: "Positive Trends", icon: TrendingUp, color: "#1E8449", soft: "#E5F2EA" },
  { key: "areas_requiring_attention", title: "Areas Requiring Attention", icon: AlertTriangle, color: "#92600A", soft: "#FBF1DC" },
  { key: "recommended_actions", title: "Recommended Actions", icon: CheckCircle, color: "#3B5170", soft: "#EEF1F5" },
];
const day = (s) => new Date(s.replace(" ", "T")).toLocaleDateString("en-PH", { dateStyle: "medium" });
const span = (r) => `${day(r.from)} – ${day(r.to)}`;
const NUM = /(₱[\d,.]+|-?\d[\d,.]*(?:\s?percent|%)?)/g;
const hl = (t) => String(t).split(NUM).map((s, i) => (i % 2 ? <strong key={i} className="font-semibold">{s}</strong> : s));
const input = "border border-[#E3E7EE] rounded-lg px-3 py-2 text-sm bg-white text-[#1F2937]";

export default function AiInsightsPanel() {
  const today = new Date().toLocaleDateString("en-CA");
  const [form, setForm] = useState({ period: "monthly", date: today, start_date: today, end_date: today });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  // Changing the period clears old insights, so they never describe other dates.
  const change = (patch) => { setForm({ ...form, ...patch }); setResult(null); setError(""); };

  const generate = async () => {
    setLoading(true);
    setError("");
    const { period, date, start_date, end_date } = form;
    const body = period === "custom" ? { period, start_date, end_date } : { period, date };
    try {
      const res = await api.post("/insights", { ...body, refresh: !!result }, { timeout: 70000 });
      setResult(res.data);
    } catch (e) {
      setError(e.response?.data?.message || "The AI service is unavailable. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  // Opening the modal starts the analysis; the server reuses a cached copy when one exists.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    generate();
  }, []);

  const dateInput = (name, label) => (
    <input type="date" aria-label={label} className={input} max={today} value={form[name]}
      disabled={loading} onChange={(e) => change({ [name]: e.target.value })} />
  );

  return (
    <section className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-['Oswald'] font-medium text-[#1F2937] flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#F0B429]" />AI-Powered System Insights
        </h3>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Period" className={`${input} capitalize`} value={form.period} disabled={loading}
            onChange={(e) => change({ period: e.target.value })}>
            {PERIODS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          {form.period === "custom"
            ? <>{dateInput("start_date", "Start date")}{dateInput("end_date", "End date")}</>
            : dateInput("date", "Any date in the period")}
          <button type="button" onClick={generate} disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F0B429] text-[#16233F] px-4 py-2 text-sm font-medium disabled:opacity-60">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Analyzing…" : result ? "Refresh Insights" : "Generate Insights"}
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-[#FBE7E9] text-[#C8202F] text-sm px-3 py-2">{error}</p>}
      {!result && !error && (
        <p className="mt-4 text-sm text-[#5F6779]">
          {loading ? "Reading your records. This can take a few seconds." : "Choose a period, then press Generate Insights."}
        </p>
      )}

      {result && (
        <div className={`mt-4 space-y-4 ${loading ? "opacity-50" : ""}`}>
          <p className="text-xs text-[#5F6779]">
            Data period: {span(result.current_range)} · Compared with: {span(result.previous_range)} · Last updated:{" "}
            {new Date(result.generated_at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}
          </p>
          <div>
            <h3 className="text-sm font-semibold text-[#16233F]">AI Executive Summary</h3>
            <p className="text-sm text-[#374151] leading-relaxed">{hl(result.insights.executive_summary)}</p>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {SECTIONS.map(({ key, title, icon: Icon, color, soft }) => (
              <div key={key} className="rounded-lg p-4" style={{ background: soft }}>
                <h3 className="text-sm font-semibold flex items-center gap-2 mb-2" style={{ color }}>
                  <Icon className="w-4 h-4" />{title}
                </h3>
                {result.insights[key].length === 0 && <p className="text-sm text-[#5F6779]">No significant items were identified for this period.</p>}
                <ul className="space-y-3">
                  {result.insights[key].map((item, i) => (
                    <li key={i} className="text-sm leading-relaxed">
                      <p className="text-[#1F2937]">{hl(item.interpretation)}</p>
                      <p className="text-xs text-[#5F6779]">Based on: {hl(item.fact)}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#94A3B8]">AI-generated from system totals. Check important figures before acting.</p>
        </div>
      )}
    </section>
  );
}
