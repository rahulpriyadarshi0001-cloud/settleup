import { BarChart3, Download, FileText, PieChart } from "lucide-react";
import { useState } from "react";
import { downloadGroupCsv } from "../api/groupApi.js";
import { formatPaiseToINR } from "../utils/currency.js";

const COLORS = [
  "#10b981", // emerald
  "#0ea5e9", // sky
  "#f59e0b", // amber
  "#ec4899", // pink
  "#8b5cf6", // violet
  "#f97316", // orange
  "#64748b", // slate
];

export const GroupAnalyticsPanel = ({ groupId, groupName, analytics }) => {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const totalSpend = analytics?.totalSpendPaise || 0;
  const byCategory = analytics?.byCategory || [];
  const byMember = analytics?.byMember || [];

  const handleExportCsv = async () => {
    setExporting(true);
    setExportError("");
    try {
      await downloadGroupCsv(groupId);
    } catch (err) {
      setExportError(err.message || "CSV download failed");
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  // Build SVG Donut arcs
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const segments = [];
  let runningOffset = 0;

  byCategory.forEach((cat, idx) => {
    const fraction = totalSpend > 0 ? cat.totalPaise / totalSpend : 0;
    const strokeDasharray = `${fraction * circumference} ${circumference}`;
    const strokeDashoffset = -runningOffset;
    runningOffset += fraction * circumference;
    segments.push({
      ...cat,
      color: COLORS[idx % COLORS.length],
      strokeDasharray,
      strokeDashoffset,
      pct: totalSpend > 0 ? Math.round(fraction * 100) : 0,
    });
  });

  const maxMemberPaid = Math.max(1, ...byMember.map((m) => m.totalPaidPaise));

  return (
    <div className="space-y-5">
      {/* Header + Exports */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
        <div>
          <h2 className="text-base font-bold text-slate-100">
            Spending Analytics &amp; Reports &mdash; {groupName}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Total Active Spend:{" "}
            <span className="font-bold text-emerald-400">{formatPaiseToINR(totalSpend)}</span>{" "}
            across {analytics?.totalExpenses || 0} expense
            {analytics?.totalExpenses === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-bold text-slate-100 hover:border-emerald-500/60 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            {exporting ? "Exporting..." : "Export CSV"}
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {exportError && (
        <p className="text-xs text-rose-400">{exportError}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Category Donut */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100 mb-4">
            <PieChart className="h-4 w-4 text-emerald-400" />
            Category Breakdown
          </h3>

          {byCategory.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Add expenses with categories to see spend charts.
            </p>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="relative h-40 w-40 shrink-0">
                <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90">
                  <circle
                    cx="75"
                    cy="75"
                    r={radius}
                    fill="transparent"
                    stroke="#1e293b"
                    strokeWidth="22"
                  />
                  {segments.map((seg) => (
                    <circle
                      key={seg.category}
                      cx="75"
                      cy="75"
                      r={radius}
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth="22"
                      strokeDasharray={seg.strokeDasharray}
                      strokeDashoffset={seg.strokeDashoffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] uppercase text-slate-400">Total</span>
                  <span className="text-xs font-extrabold text-slate-100">
                    {formatPaiseToINR(totalSpend)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2">
                {segments.map((seg) => (
                  <div key={seg.category} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-semibold text-slate-200">{seg.category}</span>
                      <span className="text-[10px] text-slate-500">({seg.count})</span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold text-slate-100">
                        {formatPaiseToINR(seg.totalPaise)}
                      </span>
                      <span className="ml-1.5 text-[10px] text-slate-400">{seg.pct}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Member Spend Bar Chart */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100 mb-4">
            <BarChart3 className="h-4 w-4 text-sky-400" />
            Who Paid Most Upfront
          </h3>

          {byMember.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No member payment data yet.</p>
          ) : (
            <div className="space-y-3.5">
              {byMember.map((m) => {
                const widthPct = Math.round((m.totalPaidPaise / maxMemberPaid) * 100);
                return (
                  <div key={m.userId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        {m.name}{" "}
                        <span className="text-[10px] text-slate-500">
                          ({m.expenseCount} bills)
                        </span>
                      </span>
                      <span className="font-bold text-emerald-400">
                        {formatPaiseToINR(m.totalPaidPaise)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-950 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
