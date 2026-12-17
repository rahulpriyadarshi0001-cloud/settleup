import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createSettlementApi } from "../api/groupApi.js";
import { paiseToRupeeInput, rupeesToPaise } from "../utils/currency.js";
import { ErrorBanner } from "./ErrorBanner.jsx";

export const SettleUpModal = ({ open, onClose, groupId, members, suggestion, onSettled }) => {
  const [fromUser, setFromUser] = useState("");
  const [toUser, setToUser] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      if (suggestion) {
        setFromUser(String(suggestion.fromUserId));
        setToUser(String(suggestion.toUserId));
        setAmountInput(paiseToRupeeInput(suggestion.amountPaise));
      } else if (members.length >= 2) {
        setFromUser(String(members[0].id));
        setToUser(String(members[1].id));
        setAmountInput("");
      }
      setError(null);
    }
  }, [open, suggestion, members]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (fromUser === toUser) {
      setError({ message: "Payer and receiver must be different members." });
      return;
    }

    const amountPaise = rupeesToPaise(amountInput);
    if (!amountPaise || amountPaise <= 0) {
      setError({ message: "Enter a valid positive settlement amount." });
      return;
    }

    setSubmitting(true);
    try {
      await createSettlementApi(groupId, {
        fromUser: Number(fromUser),
        toUser: Number(toUser),
        amountPaise,
      });
      onSettled();
      onClose();
    } catch (err) {
      setError({ message: err.message, errors: err.errors });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-100">Record Settlement</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={error?.message} errors={error?.errors} />

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Who Paid (Debtor)
            </label>
            <select
              value={fromUser}
              onChange={(e) => setFromUser(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Paid To (Creditor)
            </label>
            <select
              value={toUser}
              onChange={(e) => setToUser(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Amount (₹)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="e.g. 450.00"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? "Recording..." : "Confirm Payment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
