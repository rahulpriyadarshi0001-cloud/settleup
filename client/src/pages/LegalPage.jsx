import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

const LEGAL_COPY = {
  privacy: {
    title: "Privacy Policy",
    updated: "December 2026",
    sections: [
      {
        heading: "1. Data We Collect",
        body: "SettleUp collects your name, email address, optional UPI ID, group memberships, expense splits, chat messages, and uploaded receipt attachments strictly to compute group balances and settlements.",
      },
      {
        heading: "2. Financial & Password Security",
        body: "Passwords and password-reset tokens are one-way hashed (bcrypt / SHA-256). Expense amounts are stored as exact integer paise in PostgreSQL. SettleUp does not store bank PINs, card numbers, or hold user funds in an intermediary wallet.",
      },
      {
        heading: "3. Data Deletion",
        body: "You may request account or support ticket review via the in-app Help Center (/help).",
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    updated: "December 2026",
    sections: [
      {
        heading: "1. Ledger Calculation Tool",
        body: "SettleUp acts strictly as a shared ledger and direct peer-to-peer payment coordination tool. Direct UPI intents execute directly between members' chosen UPI apps.",
      },
      {
        heading: "2. Acceptable Use",
        body: "Users agree not to attempt unauthorized group access (IDOR), upload malicious files, or spam automated payment nudges.",
      },
    ],
  },
  refund: {
    title: "Refund & Dispute Policy",
    updated: "December 2026",
    sections: [
      {
        heading: "1. Direct Peer-to-Peer UPI Settlements",
        body: "UPI deep-link settlements transfer money directly from payer to creditor without SettleUp holding funds. Any incorrect transfer must be settled directly between group members or tracked via an offsetting settlement entry.",
      },
      {
        heading: "2. Razorpay Checkout Disputes",
        body: "Payments processed via Razorpay Checkout are subject to RBI and Razorpay settlement timelines. Raise a Support Ticket in /help with your Order ID / UTR for trace verification.",
      },
    ],
  },
};

export const LegalPage = ({ docType = "privacy" }) => {
  const doc = LEGAL_COPY[docType] || LEGAL_COPY.privacy;

  return (
    <div className="min-h-screen bg-[#0b1120] px-4 py-10">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-800 bg-slate-900/90 p-7 shadow-2xl space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to SettleUp
          </Link>
          <div className="flex gap-3 text-xs font-semibold">
            <Link to="/privacy" className="text-slate-400 hover:text-emerald-400">
              Privacy
            </Link>
            <Link to="/terms" className="text-slate-400 hover:text-emerald-400">
              Terms
            </Link>
            <Link to="/refund-policy" className="text-slate-400 hover:text-emerald-400">
              Refund Policy
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
          <ShieldCheck className="h-7 w-7 text-emerald-400" />
          <div>
            <h1 className="text-2xl font-extrabold text-slate-100">{doc.title}</h1>
            <p className="text-xs text-slate-400">Last Updated: {doc.updated}</p>
          </div>
        </div>

        <div className="space-y-4">
          {doc.sections.map((sec) => (
            <section key={sec.heading} className="space-y-1">
              <h2 className="text-sm font-bold text-slate-100">{sec.heading}</h2>
              <p className="text-xs leading-relaxed text-slate-300">{sec.body}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
