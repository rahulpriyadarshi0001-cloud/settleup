import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Receipt,
  Scale,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { deleteExpenseApi, fetchGroupExpensesApi } from "../api/expenseApi.js";
import {
  addGroupMemberApi,
  fetchGroupBalancesApi,
  fetchGroupByIdApi,
} from "../api/groupApi.js";
import { AddExpenseModal } from "../components/AddExpenseModal.jsx";
import { ErrorBanner } from "../components/ErrorBanner.jsx";
import { LoadingSpinner } from "../components/LoadingSpinner.jsx";
import { Navbar } from "../components/Navbar.jsx";
import { SettleUpModal } from "../components/SettleUpModal.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { formatPaiseToINR } from "../utils/currency.js";

export const GroupDetailPage = () => {
  const { id } = useParams();
  const groupId = Number(id);
  const { user } = useAuth();

  const [group, setGroup] = useState(null);
  const [expensesData, setExpensesData] = useState({ expenses: [], pagination: null });
  const [balancesData, setBalancesData] = useState({
    balances: [],
    simplifiedDebts: [],
    settlements: [],
  });
  const [activeTab, setActiveTab] = useState("expenses");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals & Member form
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [selectedSuggestion, setSelectedSuggestion] = useState(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState(null);
  const [inviteSuccess, setInviteSuccess] = useState("");
  const [inviting, setInviting] = useState(false);

  const loadAll = useCallback(
    async (targetPage = page) => {
      setError(null);
      try {
        const [groupRes, expRes, balRes] = await Promise.all([
          fetchGroupByIdApi(groupId),
          fetchGroupExpensesApi(groupId, targetPage, 10),
          fetchGroupBalancesApi(groupId),
        ]);
        setGroup(groupRes.data.group);
        setExpensesData(expRes.data);
        setBalancesData(balRes.data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [groupId, page]
  );

  useEffect(() => {
    setLoading(true);
    loadAll(page);
  }, [loadAll, page]);

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm("Delete this expense and recalculate group balances?")) return;
    try {
      await deleteExpenseApi(expenseId);
      await loadAll(page);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();
    setInviteError(null);
    setInviteSuccess("");
    if (!inviteEmail.trim()) {
      setInviteError("Please enter an email address.");
      return;
    }

    setInviting(true);
    try {
      const res = await addGroupMemberApi(groupId, inviteEmail.trim());
      setInviteSuccess(`Added ${res.data.member.name} (${res.data.member.email}) to group!`);
      setInviteEmail("");
      await loadAll(page);
    } catch (err) {
      setInviteError(err.message);
    } finally {
      setInviting(false);
    }
  };

  const openSettleSuggestion = (suggestion) => {
    setSelectedSuggestion(suggestion);
    setSettleModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-7">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400 mb-4"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Groups
        </Link>

        {loading ? (
          <LoadingSpinner label="Loading group ledger..." />
        ) : error && !group ? (
          <ErrorBanner message={error} />
        ) : group ? (
          <>
            <ErrorBanner message={error} />

            {/* Group Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 mb-6">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-100">{group.name}</h1>
                <p className="mt-1 text-sm text-slate-400">
                  {group.members.length} member(s) •{" "}
                  {expensesData.pagination?.totalCount || 0} expense(s)
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  onClick={() => openSettleSuggestion(null)}
                  disabled={group.members.length < 2}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-200 hover:border-emerald-500/50 disabled:opacity-40 cursor-pointer"
                >
                  <Scale className="h-4 w-4 text-emerald-400" />
                  Settle Up
                </button>
                <button
                  onClick={() => setExpenseModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Add Expense
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-slate-800 pb-3 mb-6 overflow-x-auto">
              {[
                { key: "expenses", label: "Expenses", icon: Receipt },
                { key: "balances", label: "Balances & Settle Up", icon: Scale },
                { key: "members", label: `Members (${group.members.length})`, icon: Users },
              ].map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition cursor-pointer whitespace-nowrap ${
                    activeTab === key
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/40"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>

            {/* TAB 1: EXPENSES */}
            {activeTab === "expenses" && (
              <div className="space-y-3">
                {expensesData.expenses.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
                    <Receipt className="mx-auto h-9 w-9 text-slate-500" />
                    <p className="mt-3 font-bold text-slate-200">No expenses recorded yet</p>
                    <p className="mt-1 text-sm text-slate-400">
                      Click &ldquo;Add Expense&rdquo; to log a shared bill.
                    </p>
                  </div>
                ) : (
                  <>
                    {expensesData.expenses.map((exp) => {
                      const canDelete =
                        user?.id === exp.paid_by || user?.id === group.created_by;
                      return (
                        <div
                          key={exp.id}
                          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-slate-100">{exp.title}</h3>
                                <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                                  {exp.split_type}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-400">
                                Paid by <span className="font-semibold text-slate-200">{exp.paid_by_name}</span>{" "}
                                • {new Date(exp.created_at).toLocaleDateString()}
                              </p>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="text-lg font-extrabold text-emerald-400">
                                {formatPaiseToINR(exp.amount_paise)}
                              </span>
                              {canDelete && (
                                <button
                                  onClick={() => handleDeleteExpense(exp.id)}
                                  title="Delete expense"
                                  className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Split breakdown pills */}
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                            {exp.splits.map((s) => (
                              <span
                                key={s.userId}
                                className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs text-slate-300"
                              >
                                {s.userName}:{" "}
                                <span className="font-semibold text-slate-100">
                                  {formatPaiseToINR(s.owedPaise)}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}

                    {/* Pagination Controls */}
                    {expensesData.pagination && expensesData.pagination.totalPages > 1 && (
                      <div className="flex items-center justify-between pt-3 text-sm">
                        <button
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          disabled={page <= 1}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 disabled:opacity-40 cursor-pointer"
                        >
                          Previous
                        </button>
                        <span className="text-slate-400">
                          Page {expensesData.pagination.page} of{" "}
                          {expensesData.pagination.totalPages}
                        </span>
                        <button
                          onClick={() =>
                            setPage((p) =>
                              Math.min(expensesData.pagination.totalPages, p + 1)
                            )
                          }
                          disabled={page >= expensesData.pagination.totalPages}
                          className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 2: BALANCES & SIMPLIFIED SETTLEMENTS */}
            {activeTab === "balances" && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Simplified Debt Plan */}
                <div className="space-y-3">
                  <h2 className="text-base font-bold text-slate-200">
                    Simplified Settlement Plan
                  </h2>
                  {balancesData.simplifiedDebts.length === 0 ? (
                    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
                      <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
                      <p className="mt-2 font-bold text-emerald-300">All settled up!</p>
                      <p className="text-xs text-emerald-200/70">
                        Everyone&apos;s net balance in this group is ₹0.00.
                      </p>
                    </div>
                  ) : (
                    balancesData.simplifiedDebts.map((tx, idx) => (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                      >
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-bold text-rose-300">{tx.fromName}</span>
                          <ArrowRight className="h-4 w-4 text-slate-500" />
                          <span className="font-bold text-emerald-300">{tx.toName}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-extrabold text-slate-100">
                            {formatPaiseToINR(tx.amountPaise)}
                          </span>
                          <button
                            onClick={() => openSettleSuggestion(tx)}
                            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                          >
                            Settle Up
                          </button>
                        </div>
                      </div>
                    ))
                  )}

                  {/* Settlement History */}
                  {balancesData.settlements.length > 0 && (
                    <div className="pt-4 space-y-2">
                      <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider">
                        Recent Settlements
                      </h3>
                      {balancesData.settlements.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-2.5 text-xs"
                        >
                          <span className="text-slate-300">
                            <strong>{s.from_name}</strong> paid <strong>{s.to_name}</strong>
                          </span>
                          <span className="font-bold text-emerald-400">
                            {formatPaiseToINR(s.amount_paise)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Member Net Balances */}
                <div className="space-y-3">
                  <h2 className="text-base font-bold text-slate-200">Member Net Balances</h2>
                  <div className="space-y-2.5">
                    {balancesData.balances.map((b) => (
                      <div
                        key={b.userId}
                        className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                      >
                        <div>
                          <p className="font-bold text-slate-100">
                            {b.name} {b.userId === user?.id ? "(You)" : ""}
                          </p>
                          <p className="text-xs text-slate-400">
                            Paid {formatPaiseToINR(b.totalPaidPaise)} • Share{" "}
                            {formatPaiseToINR(b.totalOwedPaise)}
                          </p>
                        </div>
                        <span
                          className={`text-sm font-extrabold ${
                            b.netPaise > 0
                              ? "text-emerald-400"
                              : b.netPaise < 0
                              ? "text-rose-400"
                              : "text-slate-400"
                          }`}
                        >
                          {b.netPaise > 0
                            ? `+${formatPaiseToINR(b.netPaise)}`
                            : b.netPaise < 0
                            ? `-${formatPaiseToINR(Math.abs(b.netPaise))}`
                            : "₹0.00"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: MEMBERS & INVITE */}
            {activeTab === "members" && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="space-y-2.5">
                  <h2 className="text-base font-bold text-slate-200">Group Members</h2>
                  {group.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                    >
                      <div>
                        <p className="font-bold text-slate-100">
                          {m.name} {m.id === user?.id ? "(You)" : ""}
                        </p>
                        <p className="text-xs text-slate-400">{m.email}</p>
                      </div>
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-0.5 text-xs font-semibold capitalize text-slate-300">
                        {m.role}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 h-fit">
                  <h2 className="flex items-center gap-2 text-base font-bold text-slate-200 mb-3">
                    <UserPlus className="h-4 w-4 text-emerald-400" />
                    Add Member by Email
                  </h2>
                  <p className="text-xs text-slate-400 mb-4">
                    The user must already have a registered SettleUp account.
                  </p>
                  <form onSubmit={handleInviteMember} className="space-y-3">
                    <ErrorBanner message={inviteError} />
                    {inviteSuccess && (
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-300">
                        {inviteSuccess}
                      </div>
                    )}
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="friend@example.com"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={inviting}
                      className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                    >
                      {inviting ? "Adding..." : "Add to Group"}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </>
        ) : null}
      </main>

      {group && (
        <>
          <AddExpenseModal
            open={expenseModalOpen}
            onClose={() => setExpenseModalOpen(false)}
            groupId={groupId}
            members={group.members}
            onAdded={() => {
              setPage(1);
              loadAll(1);
            }}
          />
          <SettleUpModal
            open={settleModalOpen}
            onClose={() => setSettleModalOpen(false)}
            groupId={groupId}
            members={group.members}
            suggestion={selectedSuggestion}
            onSettled={() => loadAll(page)}
          />
        </>
      )}
    </div>
  );
};
