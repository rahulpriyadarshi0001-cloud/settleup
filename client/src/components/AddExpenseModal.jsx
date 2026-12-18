import { Camera, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { generateIdempotencyKey } from "../api/client.js";
import { createExpenseApi, updateExpenseApi } from "../api/expenseApi.js";
import { fetchFxRatesApi } from "../api/groupApi.js";
import { useAuth } from "../context/AuthContext.jsx";
import { formatPaiseToINR, paiseToRupeeInput, rupeesToPaise } from "../utils/currency.js";
import { ErrorBanner } from "./ErrorBanner.jsx";
import { ItemizedScannerModal } from "./ItemizedScannerModal.jsx";

const SPLIT_TABS = ["EQUAL", "EXACT", "PERCENT"];
const CATEGORIES = ["General", "Food", "Stay", "Travel", "Shopping", "Utilities", "Entertainment"];
const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "THB", "SGD", "JPY"];

export const AddExpenseModal = ({
  open,
  onClose,
  groupId,
  members,
  expenseToEdit = null,
  onSaved,
}) => {
  const { user } = useAuth();
  const isEditing = Boolean(expenseToEdit);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [currencyCode, setCurrencyCode] = useState("INR");
  const [fxRates, setFxRates] = useState({ INR: 1 });
  const [amountInput, setAmountInput] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [splitType, setSplitType] = useState("EQUAL");
  const [selectedIds, setSelectedIds] = useState([]);
  const [exactInputs, setExactInputs] = useState({});
  const [percentInputs, setPercentInputs] = useState({});
  const [receiptUrl, setReceiptUrl] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || members.length === 0) return;

    fetchFxRatesApi()
      .then((res) => {
        if (res.data?.rates) setFxRates(res.data.rates);
      })
      .catch(() => {});

    setError(null);
    setIdempotencyKey(generateIdempotencyKey());
    const emptyMap = {};
    for (const m of members) emptyMap[m.id] = "";

    if (expenseToEdit) {
      setTitle(expenseToEdit.title || "");
      setCategory(expenseToEdit.category || "General");
      setCurrencyCode("INR");
      setAmountInput(paiseToRupeeInput(expenseToEdit.amount_paise));
      setPaidBy(String(expenseToEdit.paid_by));
      setReceiptUrl(expenseToEdit.receipt_url || "");
      const mode = expenseToEdit.split_type || "EQUAL";
      setSplitType(mode === "PERCENT" ? "EXACT" : mode);
      setSelectedIds(
        (expenseToEdit.splits || []).filter((s) => s.owedPaise > 0).map((s) => s.userId)
      );
      const preExact = { ...emptyMap };
      for (const s of expenseToEdit.splits || []) {
        preExact[s.userId] = paiseToRupeeInput(s.owedPaise);
      }
      setExactInputs(preExact);
      setPercentInputs(emptyMap);
    } else {
      setTitle("");
      setCategory("General");
      setCurrencyCode("INR");
      setAmountInput("");
      setPaidBy(String(user?.id || members[0].id));
      setSplitType("EQUAL");
      setSelectedIds(members.map((m) => m.id));
      setExactInputs(emptyMap);
      setPercentInputs(emptyMap);
      setReceiptUrl("");
    }
  }, [open, members, user, expenseToEdit]);

  if (!open) return null;

  const amountPaise = rupeesToPaise(amountInput);
  const hasValidAmount = amountPaise !== null && amountPaise > 0;
  const fxRate = Number(fxRates[currencyCode] || 1);
  const estimatedInrPaise =
    hasValidAmount && currencyCode !== "INR" ? Math.round(amountPaise * fxRate) : amountPaise || 0;

  const exactTotalPaise = members.reduce((sum, m) => {
    const val = exactInputs[m.id];
    if (!val || String(val).trim() === "") return sum;
    return sum + (rupeesToPaise(val) ?? 0);
  }, 0);

  const exactHasInvalidNumber = members.some((m) => {
    const val = exactInputs[m.id];
    return val && String(val).trim() !== "" && rupeesToPaise(val) === null;
  });

  const exactRemainingPaise = (amountPaise || 0) - exactTotalPaise;

  const percentTotal = members.reduce((sum, m) => {
    const num = Number(percentInputs[m.id] || 0);
    return sum + (Number.isFinite(num) ? num : 0);
  }, 0);
  const percentRemaining = Math.round((100 - percentTotal) * 100) / 100;

  const isSplitValid = (() => {
    if (!hasValidAmount || title.trim().length === 0) return false;
    if (splitType === "EQUAL") return selectedIds.length > 0;
    if (splitType === "EXACT") return !exactHasInvalidNumber && exactRemainingPaise === 0;
    if (splitType === "PERCENT") return Math.abs(percentRemaining) < 1e-6;
    return false;
  })();

  const toggleParticipant = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleReceiptUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_400_000) {
      setError({ message: "Receipt photo must be under 1.4 MB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setReceiptUrl(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const handleApplyItemized = (parsed) => {
    setTitle(parsed.title);
    setCategory(parsed.category || "Food");
    setCurrencyCode("INR");
    setAmountInput(paiseToRupeeInput(parsed.totalPaise));
    setSplitType("EXACT");
    const nextExact = {};
    for (const m of members) {
      nextExact[m.id] = paiseToRupeeInput(parsed.exactSplitsMap[m.id] || 0);
    }
    setExactInputs(nextExact);
    if (parsed.receiptUrl) setReceiptUrl(parsed.receiptUrl);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!hasValidAmount) {
      setError({ message: "Enter a valid positive amount (up to 2 decimal places)." });
      return;
    }

    const payload = {
      title: title.trim(),
      category,
      currencyCode,
      amountPaise,
      paidBy: Number(paidBy),
      splitType,
      receiptUrl: receiptUrl || null,
    };

    if (splitType === "EQUAL") {
      payload.participantIds = selectedIds;
    } else if (splitType === "EXACT") {
      payload.splits = members.map((m) => ({
        userId: m.id,
        owedPaise: exactInputs[m.id] ? rupeesToPaise(exactInputs[m.id]) ?? 0 : 0,
      }));
    } else if (splitType === "PERCENT") {
      payload.splits = members.map((m) => ({
        userId: m.id,
        percent: Number(percentInputs[m.id] || 0),
      }));
    }

    setSubmitting(true);
    try {
      if (isEditing) {
        await updateExpenseApi(expenseToEdit.id, payload);
      } else {
        await createExpenseApi(groupId, payload, idempotencyKey);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError({ message: err.message, errors: err.errors });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm overflow-y-auto">
        <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl my-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-100">
              {isEditing ? "Edit Expense" : "Add Expense"}
            </h2>
            <div className="flex items-center gap-2">
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Bill Split
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <ErrorBanner message={error?.message} errors={error?.errors} />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Description
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Goa Hotel, Dinner, Cab"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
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
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Currency
                </label>
                <select
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Amount ({currencyCode})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="1200.50"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Paid By
                </label>
                <select
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.id === user?.id ? "(You)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {currencyCode !== "INR" && hasValidAmount && (
              <p className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-[11px] text-sky-300">
                FX Conversion: 1 {currencyCode} ≈ ₹{fxRate} &rarr; Stored as{" "}
                <strong>{formatPaiseToINR(estimatedInrPaise)}</strong> in group ledger.
              </p>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Split Mode
              </label>
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-950 p-1 border border-slate-800">
                {SPLIT_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSplitType(tab)}
                    className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                      splitType === tab
                        ? "bg-emerald-500 text-slate-950"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab === "EQUAL" ? "Equal" : tab === "EXACT" ? `Exact (${currencyCode})` : "Percent (%)"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 max-h-48 overflow-y-auto">
              {splitType === "EQUAL" &&
                members.map((m) => {
                  const checked = selectedIds.includes(m.id);
                  const share =
                    checked && hasValidAmount && selectedIds.length > 0
                      ? Math.floor(estimatedInrPaise / selectedIds.length)
                      : 0;
                  return (
                    <label
                      key={m.id}
                      className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-800/50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 text-sm text-slate-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParticipant(m.id)}
                          className="h-4 w-4 accent-emerald-500"
                        />
                        {m.name}
                      </span>
                      <span className="text-xs font-semibold text-slate-400">
                        {checked && hasValidAmount ? `~${formatPaiseToINR(share)}` : "₹0.00"}
                      </span>
                    </label>
                  );
                })}

              {splitType === "EXACT" &&
                members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 py-1">
                    <span className="text-sm text-slate-200 truncate">{m.name}</span>
                    <div className="relative w-32">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={exactInputs[m.id] || ""}
                        onChange={(e) =>
                          setExactInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        placeholder="0.00"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-right text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                ))}

              {splitType === "PERCENT" &&
                members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-3 py-1">
                    <span className="text-sm text-slate-200 truncate">{m.name}</span>
                    <div className="relative w-28">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={percentInputs[m.id] || ""}
                        onChange={(e) =>
                          setPercentInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                        }
                        placeholder="0"
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 pl-2.5 pr-7 py-1.5 text-right text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                      <span className="absolute right-2.5 top-2 text-xs text-slate-500">%</span>
                    </div>
                  </div>
                ))}
            </div>

            {splitType === "EXACT" && (
              <div
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold flex justify-between ${
                  !exactHasInvalidNumber && exactRemainingPaise === 0 && hasValidAmount
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-300"
                }`}
              >
                <span>Assigned: {(exactTotalPaise / 100).toFixed(2)} {currencyCode}</span>
                <span>
                  {exactHasInvalidNumber
                    ? "Invalid decimal format"
                    : exactRemainingPaise === 0 && hasValidAmount
                      ? "Exact match ✓"
                      : `Remaining: ${(exactRemainingPaise / 100).toFixed(2)} ${currencyCode}`}
                </span>
              </div>
            )}

            {splitType === "PERCENT" && (
              <div
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold flex justify-between ${
                  Math.abs(percentRemaining) < 1e-6
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-300"
                }`}
              >
                <span>Total: {percentTotal.toFixed(2)}%</span>
                <span>
                  {Math.abs(percentRemaining) < 1e-6
                    ? "100% allocated ✓"
                    : `Remaining: ${percentRemaining}%`}
                </span>
              </div>
            )}

            {/* Receipt Attachment */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer hover:text-emerald-300">
                <Camera className="h-4 w-4 text-sky-400" />
                {receiptUrl ? "Receipt Attached ✓ (Replace)" : "Attach Receipt Photo (Optional)"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleReceiptUpload}
                  className="hidden"
                />
              </label>
              {receiptUrl && (
                <button
                  type="button"
                  onClick={() => setReceiptUrl("")}
                  className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !isSplitValid}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
              >
                {submitting ? "Saving..." : isEditing ? "Update Expense" : "Save Expense"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <ItemizedScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        members={members}
        onApplyItemized={handleApplyItemized}
      />
    </>
  );
};
