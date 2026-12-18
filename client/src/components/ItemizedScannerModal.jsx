import { Camera, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useState } from "react";
import { scanReceiptApi } from "../api/expenseApi.js";
import { formatPaiseToINR, paiseToRupeeInput, rupeesToPaise } from "../utils/currency.js";
import { ErrorBanner } from "./ErrorBanner.jsx";

export const ItemizedScannerModal = ({ open, onClose, members, onApplyItemized }) => {
  const [merchantName, setMerchantName] = useState("");
  const [rawTextHint, setRawTextHint] = useState("");
  const [receiptDataUrl, setReceiptDataUrl] = useState("");
  const [items, setItems] = useState([
    { name: "Paneer Tikka", priceInput: "320", assignedIds: members.map((m) => m.id) },
  ]);
  const [taxInput, setTaxInput] = useState("0");
  const [scanning, setScanning] = useState(false);
  const [scanSource, setScanSource] = useState("");
  const [error, setError] = useState(null);

  if (!open) return null;

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_400_000) {
      setError({ message: "Please select a receipt image smaller than 1.4 MB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setReceiptDataUrl(String(reader.result || ""));
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleAiScan = async () => {
    setError(null);
    setScanning(true);
    try {
      const res = await scanReceiptApi({
        imageBase64: receiptDataUrl || undefined,
        mimeType: receiptDataUrl ? receiptDataUrl.slice(5, receiptDataUrl.indexOf(";")) : "image/jpeg",
        rawTextHint: rawTextHint || (!receiptDataUrl ? "Demo Bill" : undefined),
      });
      const data = res.data;
      setMerchantName(data.merchantName || "Scanned Bill");
      setTaxInput(paiseToRupeeInput(data.taxPaise || 0));
      setScanSource(data.source || "");
      const allIds = members.map((m) => m.id);
      setItems(
        (data.items || []).map((it) => ({
          name: it.name,
          priceInput: paiseToRupeeInput(it.pricePaise),
          assignedIds: allIds,
        }))
      );
    } catch (err) {
      setError({ message: err.message });
    } finally {
      setScanning(false);
    }
  };

  const toggleItemMember = (idx, userId) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const exists = it.assignedIds.includes(userId);
        return {
          ...it,
          assignedIds: exists
            ? it.assignedIds.filter((id) => id !== userId)
            : [...it.assignedIds, userId],
        };
      })
    );
  };

  const computeShares = () => {
    const perUserSubTotal = {};
    for (const m of members) perUserSubTotal[m.id] = 0;

    let subtotalPaise = 0;
    for (const it of items) {
      const p = rupeesToPaise(it.priceInput) || 0;
      if (p <= 0 || it.assignedIds.length === 0) continue;
      subtotalPaise += p;
      const base = Math.floor(p / it.assignedIds.length);
      const rem = p % it.assignedIds.length;
      it.assignedIds.forEach((uid, idx) => {
        perUserSubTotal[uid] = (perUserSubTotal[uid] || 0) + base + (idx < rem ? 1 : 0);
      });
    }

    const taxPaise = rupeesToPaise(taxInput) || 0;
    const totalPaise = subtotalPaise + taxPaise;

    // Distribute tax/GST proportionally by each member's subtotal
    const finalPaise = { ...perUserSubTotal };
    if (taxPaise > 0 && subtotalPaise > 0) {
      let taxAllocated = 0;
      const activeIds = members
        .map((m) => m.id)
        .filter((id) => perUserSubTotal[id] > 0);
      activeIds.forEach((uid) => {
        const share = Math.floor((taxPaise * perUserSubTotal[uid]) / subtotalPaise);
        finalPaise[uid] += share;
        taxAllocated += share;
      });
      let remTax = taxPaise - taxAllocated;
      let i = 0;
      while (remTax > 0 && activeIds.length > 0) {
        finalPaise[activeIds[i % activeIds.length]] += 1;
        remTax -= 1;
        i += 1;
      }
    }

    return { totalPaise, finalPaise };
  };

  const { totalPaise, finalPaise } = computeShares();

  const handleApply = () => {
    if (totalPaise <= 0) {
      setError({ message: "Add at least one valid dish assigned to at least 1 friend." });
      return;
    }
    onApplyItemized({
      title: merchantName.trim() || "Itemized Restaurant Bill",
      category: "Food",
      totalPaise,
      receiptUrl: receiptDataUrl || null,
      exactSplitsMap: finalPaise,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl my-8 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-slate-100">
              AI Receipt Scanner &amp; Itemized Dish Splitter
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ErrorBanner message={error?.message} />

        {/* Upload / AI Scan Row */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/50 cursor-pointer">
              <Camera className="h-4 w-4 text-sky-400" />
              {receiptDataUrl ? "Receipt Photo Selected" : "Upload Bill Photo (PNG/JPG)"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleAiScan}
              disabled={scanning}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {scanning ? "Scanning Bill..." : "Scan Items (AI / Demo)"}
            </button>

            {scanSource && (
              <span className="text-[11px] text-emerald-400 font-semibold">
                Mode: {scanSource}
              </span>
            )}
          </div>

          <textarea
            rows={2}
            value={rawTextHint}
            onChange={(e) => setRawTextHint(e.target.value)}
            placeholder={"Optional quick paste (1 item per line):\nPaneer Tikka 320\nBiryani 420\nGST 46"}
            className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {/* Merchant & Tax */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Merchant / Title
            </label>
            <input
              type="text"
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              placeholder="e.g. Spice Garden Dinner"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Tax / GST (₹ — split proportionally)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={taxInput}
              onChange={(e) => setTaxInput(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Dishes */}
        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
          {items.map((it, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={it.name}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                    )
                  }
                  placeholder="Dish name"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={it.priceInput}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, priceInput: e.target.value } : row))
                    )
                  }
                  placeholder="₹"
                  className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 text-right"
                />
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1.5 text-rose-400 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {members.map((m) => {
                  const selected = it.assignedIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleItemMember(idx, m.id)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                        selected
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-slate-900 text-slate-500 border border-slate-800"
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setItems((prev) => [
              ...prev,
              { name: "", priceInput: "", assignedIds: members.map((m) => m.id) },
            ])
          }
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Another Dish
        </button>

        {/* Computed Footer */}
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-1">
          <div className="flex justify-between font-bold text-slate-100">
            <span>Calculated Bill Total (incl. GST):</span>
            <span className="text-emerald-400">{formatPaiseToINR(totalPaise)}</span>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] text-slate-300 pt-1">
            {members.map((m) => (
              <span key={m.id}>
                {m.name}: <strong>{formatPaiseToINR(finalPaise[m.id] || 0)}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            Apply Exact Dish Split
          </button>
        </div>
      </div>
    </div>
  );
};
