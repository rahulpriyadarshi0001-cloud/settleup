import { CalendarClock, Play, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  createGroupRecurringApi,
  deleteGroupRecurringApi,
  runDueRecurringApi,
  toggleGroupRecurringApi,
} from "../api/groupApi.js";
import { formatPaiseToINR, rupeesToPaise } from "../utils/currency.js";
import { ErrorBanner } from "./ErrorBanner.jsx";

export const GroupRecurringPanel = ({ groupId, members, rules, onChanged }) => {
  const [title, setTitle] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [category, setCategory] = useState("Utilities");
  const [interval, setInterval] = useState("MONTHLY");
  const [startNow, setStartNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [runningDue, setRunningDue] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");

  const handleCreate = async (e) => {
    e.preventDefault();
    setError(null);
    setNotice("");

    const amountPaise = rupeesToPaise(amountInput);
    if (!title.trim() || !amountPaise || amountPaise <= 0) {
      setError({ message: "Enter a bill title and positive amount." });
      return;
    }

    setSubmitting(true);
    try {
      await createGroupRecurringApi(groupId, {
        title: title.trim(),
        category,
        amountPaise,
        splitType: "EQUAL",
        participantIds: members.map((m) => m.id),
        interval,
        startNow,
      });
      setTitle("");
      setAmountInput("");
      setNotice(
        startNow
          ? "Recurring bill scheduled & first bill posted!"
          : "Recurring bill scheduled!"
      );
      onChanged();
    } catch (err) {
      setError({ message: err.message, errors: err.errors });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (rule) => {
    try {
      await toggleGroupRecurringApi(groupId, rule.id, !rule.is_active);
      onChanged();
    } catch (err) {
      setError({ message: err.message });
    }
  };

  const handleDelete = async (ruleId) => {
    try {
      await deleteGroupRecurringApi(groupId, ruleId);
      onChanged();
    } catch (err) {
      setError({ message: err.message });
    }
  };

  const handleRunDue = async () => {
    setRunningDue(true);
    setNotice("");
    try {
      const res = await runDueRecurringApi(groupId);
      setNotice(res.message);
      onChanged();
    } catch (err) {
      setError({ message: err.message });
    } finally {
      setRunningDue(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Create Form */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-emerald-400" />
          <h2 className="text-sm font-bold text-slate-100">
            Schedule Recurring Bill (Rent, Wi-Fi, Maid)
          </h2>
        </div>

        <form onSubmit={handleCreate} className="space-y-3">
          <ErrorBanner message={error?.message} errors={error?.errors} />
          {notice && (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
              {notice}
            </p>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Bill Name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Flat Wi-Fi Fiber"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Amount (₹)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="999"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="Utilities">Utilities</option>
                <option value="Stay">Stay</option>
                <option value="Food">Food</option>
                <option value="General">General</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Repeat
              </label>
              <select
                value={interval}
                onChange={(e) => setInterval(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="WEEKLY">Weekly</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={startNow}
              onChange={(e) => setStartNow(e.target.checked)}
              className="accent-emerald-500"
            />
            Post first occurrence immediately &amp; schedule next cycle
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {submitting ? "Scheduling..." : "Save Recurring Equal Split"}
          </button>
        </form>
      </section>

      {/* Active Rules List */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-100">
            Active Schedules ({rules.length})
          </h2>
          <button
            type="button"
            onClick={handleRunDue}
            disabled={runningDue}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
          >
            <Play className="h-3 w-3" />
            {runningDue ? "Checking..." : "Run Due Now"}
          </button>
        </div>

        {rules.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No recurring bills yet. Schedule flat rent or Wi-Fi on the left.
          </p>
        ) : (
          <div className="space-y-2.5">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-100">{r.title}</span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                      {r.interval}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {formatPaiseToINR(r.amount_paise)} &bull; Paid by {r.paid_by_name}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Next run: {new Date(r.next_run_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggle(r)}
                    className={`rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                      r.is_active
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : "bg-slate-800 text-slate-400 border border-slate-700"
                    }`}
                  >
                    {r.is_active ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="rounded-lg border border-slate-700 p-1.5 text-rose-400 hover:border-rose-500/50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
