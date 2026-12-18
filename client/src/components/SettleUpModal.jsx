import { CheckCircle2, CreditCard, ExternalLink, QrCode, X } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import {
  confirmUpiOrderApi,
  createPaymentOrderApi,
  createSettlementApi,
} from "../api/groupApi.js";
import { generateIdempotencyKey } from "../api/client.js";
import { paiseToRupeeInput, rupeesToPaise } from "../utils/currency.js";
import { ErrorBanner } from "./ErrorBanner.jsx";

export const SettleUpModal = ({ open, onClose, groupId, members, suggestion, onSettled }) => {
  const [fromUser, setFromUser] = useState("");
  const [toUser, setToUser] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [mode, setMode] = useState("UPI_INTENT"); // UPI_INTENT | RAZORPAY | MANUAL
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const [paymentOrder, setPaymentOrder] = useState(null);
  const [upiUri, setUpiUri] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [utrRef, setUtrRef] = useState("");
  const [gatewayMode, setGatewayMode] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");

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
      setMode("UPI_INTENT");
      setPaymentOrder(null);
      setUpiUri("");
      setQrDataUrl("");
      setUtrRef("");
      setGatewayMode("");
      setError(null);
      setIdempotencyKey(generateIdempotencyKey());
    }
  }, [open, suggestion, members]);

  if (!open) return null;

  const amountPaise = rupeesToPaise(amountInput);

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (fromUser === toUser) {
      setError({ message: "Payer and receiver must be different members." });
      return;
    }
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

  const handleCreateOrder = async (provider) => {
    setError(null);
    if (fromUser === toUser) {
      setError({ message: "Payer and receiver must be different members." });
      return;
    }
    if (!amountPaise || amountPaise <= 0) {
      setError({ message: "Enter a valid positive settlement amount." });
      return;
    }

    setSubmitting(true);
    try {
      const res = await createPaymentOrderApi(
        groupId,
        {
          toUser: Number(toUser),
          amountPaise,
          provider,
        },
        idempotencyKey
      );
      setPaymentOrder(res.data.order);
      setGatewayMode(res.data.gatewayMode || "sandbox");
      if (res.data.upiUri) {
        setUpiUri(res.data.upiUri);
        const qr = await QRCode.toDataURL(res.data.upiUri, { width: 200, margin: 1 });
        setQrDataUrl(qr);
      }
    } catch (err) {
      setError({ message: err.message, errors: err.errors });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmUpi = async () => {
    if (!paymentOrder) return;
    setError(null);
    setSubmitting(true);
    try {
      await confirmUpiOrderApi(groupId, paymentOrder.id, utrRef.trim() || undefined);
      onSettled();
      onClose();
    } catch (err) {
      setError({ message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl my-8 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-100">Settle Balance</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1">
          {[
            { id: "UPI_INTENT", label: "UPI QR" },
            { id: "RAZORPAY", label: "Razorpay" },
            { id: "MANUAL", label: "Manual" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setPaymentOrder(null);
                setError(null);
              }}
              className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                mode === tab.id
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <ErrorBanner message={error?.message} errors={error?.errors} />

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Who Paid (Debtor)
            </label>
            <select
              value={fromUser}
              onChange={(e) => setFromUser(e.target.value)}
              disabled={mode !== "MANUAL"}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none disabled:opacity-70"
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
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.upi_id ? `(${m.upi_id})` : ""}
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
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* UPI QR + Deep Link Flow */}
        {mode === "UPI_INTENT" && (
          <div className="space-y-3 pt-1">
            {!paymentOrder ? (
              <button
                type="button"
                onClick={() => handleCreateOrder("UPI_INTENT")}
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <QrCode className="h-4 w-4" />
                {submitting ? "Generating QR..." : "Generate 1-Tap UPI QR & Link"}
              </button>
            ) : (
              <div className="rounded-xl border border-emerald-500/30 bg-slate-950 p-4 text-center space-y-3">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="UPI Payment QR Code"
                    className="mx-auto rounded-lg border border-slate-700 bg-white p-2"
                  />
                )}
                {upiUri && (
                  <a
                    href={upiUri}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open GPay / PhonePe / Paytm
                  </a>
                )}
                <div className="pt-2 border-t border-slate-800 space-y-2 text-left">
                  <label className="block text-[11px] font-semibold text-slate-400">
                    Optional UPI Ref / UTR after paying:
                  </label>
                  <input
                    type="text"
                    value={utrRef}
                    onChange={(e) => setUtrRef(e.target.value)}
                    placeholder="e.g. 432198765432"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmUpi}
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {submitting ? "Settling..." : "I Have Paid — Record Settlement"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Razorpay Order Flow */}
        {mode === "RAZORPAY" && (
          <div className="space-y-3 pt-1">
            {!paymentOrder ? (
              <button
                type="button"
                onClick={() => handleCreateOrder("RAZORPAY")}
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
              >
                <CreditCard className="h-4 w-4" />
                {submitting ? "Creating Order..." : "Create Razorpay Payment Order"}
              </button>
            ) : (
              <div className="rounded-xl border border-sky-500/30 bg-slate-950 p-4 text-xs space-y-2">
                <p className="font-bold text-sky-300">
                  Order Created ({gatewayMode === "live" ? "Live Razorpay" : "Sandbox Mode"})
                </p>
                <p className="text-slate-300">
                  Order ID: <code className="text-emerald-400">{paymentOrder.external_order_id}</code>
                </p>
                <p className="text-slate-400">
                  Once Razorpay fires <code>POST /api/webhooks/razorpay</code> with a valid HMAC-SHA256{" "}
                  <code>X-Razorpay-Signature</code>, the settlement records automatically.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Manual Cash / Record Flow */}
        {mode === "MANUAL" && (
          <form onSubmit={handleManualSubmit} className="flex justify-end gap-2.5 pt-2">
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
          </form>
        )}
      </div>
    </div>
  );
};
