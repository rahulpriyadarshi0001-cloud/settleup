import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  LifeBuoy,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { createSupportTicketApi, fetchSupportTicketsApi } from "../api/supportApi.js";
import { ErrorBanner } from "../components/ErrorBanner.jsx";
import { Navbar } from "../components/Navbar.jsx";

const FAQ_ITEMS = [
  {
    id: "debt-simplification",
    question: "How does Debt Simplification reduce transfers?",
    answer:
      "SettleUp calculates every member's single Net Balance (Total Paid - Total Owed + Settlements Paid - Settlements Received) and greedily pairs the biggest debtor with the biggest creditor. A 4-person web of 6 debts becomes at most 3 transfers.",
  },
  {
    id: "paise-rounding",
    question: "Where do remainder paise go in an Equal Split?",
    answer:
      "SettleUp stores money as exact integer paise (no floating-point ₹0.01 drift). For ₹100 / 3 = 3333 paise remainder 1, the extra 1 paise goes deterministically to the earliest participants (3334, 3333, 3333).",
  },
  {
    id: "edit-delete",
    question: "Who can edit or delete an expense?",
    answer:
      "Only the person who paid for the expense or the group creator (admin) can edit or soft-delete it. Every edit, deletion, and settlement is permanently logged in the Members & Activity tab and announced in Group Chat.",
  },
  {
    id: "invite-links",
    question: "How do Shareable Invite Links work?",
    answer:
      "In any group's Members & Activity tab, click Generate Invite Link to create a 48-hour, 25-use token link. Anyone with the link can preview the group and join in one click after signing in.",
  },
  {
    id: "group-chat",
    question: "How do I discuss a specific expense in Group Chat?",
    answer:
      "Open the Expenses tab, click the Discuss icon on any expense row, and type your question in the Group Chat tab. Your message attaches a live quote card referencing that exact expense.",
  },
];

const CATEGORIES = [
  { value: "EXPENSE_DISPUTE", label: "Expense / Balance Question" },
  { value: "BUG", label: "Report a Bug" },
  { value: "FEATURE", label: "Feature Request" },
  { value: "ACCOUNT", label: "Account & Security" },
  { value: "OTHER", label: "Other" },
];

export const HelpPage = () => {
  const [search, setSearch] = useState("");
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [category, setCategory] = useState("EXPENSE_DISPUTE");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState("");

  const loadTickets = async () => {
    setLoadingTickets(true);
    try {
      const res = await fetchSupportTicketsApi();
      setTickets(res.data.tickets || []);
    } catch (err) {
      setError({ message: err.message });
    } finally {
      setLoadingTickets(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const filteredFaqs = FAQ_ITEMS.filter(
    (item) =>
      item.question.toLowerCase().includes(search.toLowerCase()) ||
      item.answer.toLowerCase().includes(search.toLowerCase())
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg("");

    if (subject.trim().length < 3 || message.trim().length < 10) {
      setError({
        message: "Please provide a clear subject (3+ chars) and description (10+ chars).",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await createSupportTicketApi({
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setTickets((prev) => [res.data.ticket, ...prev]);
      setSubject("");
      setMessage("");
      setSuccessMsg("Support ticket submitted! We will review it shortly.");
    } catch (err) {
      setError({ message: err.message, errors: err.errors });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b1120]">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-8 space-y-8">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400 mb-3"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <LifeBuoy className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-100">Help &amp; Support Center</h1>
              <p className="text-sm text-slate-400">
                Learn how splits and debt simplification work, or contact SettleUp Support.
              </p>
            </div>
          </div>
        </div>

        {/* Debt Simplification Mini Guide */}
        <section className="rounded-2xl border border-sky-500/20 bg-gradient-to-br from-slate-900 to-sky-950/20 p-5">
          <div className="flex items-center gap-2 text-sky-400 mb-2">
            <Sparkles className="h-4 w-4" />
            <h2 className="text-sm font-bold uppercase tracking-wider">
              Quick Example: How Debt Simplification Works
            </h2>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Suppose <strong className="text-slate-100">Aman</strong> owes{" "}
            <strong className="text-slate-100">Rahul ₹500</strong> and{" "}
            <strong className="text-slate-100">Rahul</strong> owes{" "}
            <strong className="text-slate-100">Priya ₹500</strong>. Instead of two separate UPI
            transfers, SettleUp cancels Rahul&apos;s middle hop (net ₹0) and recommends{" "}
            <span className="font-semibold text-emerald-400">Aman pays Priya ₹500</span> directly.
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* FAQ Column */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-100">
                <HelpCircle className="h-5 w-5 text-emerald-400" />
                Frequently Asked Questions
              </h2>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search help topics (e.g. split, paise, invite)..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-10 pr-4 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="space-y-3">
              {filteredFaqs.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs text-slate-400">
                  No FAQ articles match &ldquo;{search}&rdquo;. Submit a ticket on the right!
                </div>
              ) : (
                filteredFaqs.map((faq) => (
                  <div
                    key={faq.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/80 p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-100">{faq.question}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{faq.answer}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Support Ticket Form + History */}
          <section className="space-y-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
              <h2 className="text-lg font-bold text-slate-100 mb-1">Raise a Support Ticket</h2>
              <p className="text-xs text-slate-400 mb-4">
                Found a bug or dispute in a shared group? Log it directly in PostgreSQL.
              </p>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <ErrorBanner message={error?.message} errors={error?.errors} />

                {successMsg && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {successMsg}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Need help verifying Goa Trip split"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Details
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe what happened..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? "Submitting..." : "Submit Support Ticket"}
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
              <h3 className="text-sm font-bold text-slate-100 mb-3">
                Your Recent Tickets ({tickets.length})
              </h3>
              {loadingTickets ? (
                <p className="text-xs text-slate-400">Loading tickets...</p>
              ) : tickets.length === 0 ? (
                <p className="text-xs text-slate-500">You have not submitted any tickets yet.</p>
              ) : (
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {tickets.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-100 truncate">
                          {t.subject}
                        </span>
                        <span className="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                          {t.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400 line-clamp-2">{t.message}</p>
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        {t.category} &bull; {new Date(t.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
