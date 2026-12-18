import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  History,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  Pencil,
  PieChart,
  Plus,
  Receipt,
  Scale,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { deleteExpenseApi, fetchGroupExpensesApi } from "../api/expenseApi.js";
import {
  addGroupMemberApi,
  createGroupInviteApi,
  fetchGroupActivityApi,
  fetchGroupAnalyticsApi,
  fetchGroupBalancesApi,
  fetchGroupByIdApi,
  fetchGroupMessagesApi,
  fetchGroupRecurringApi,
  sendNudgeApi,
} from "../api/groupApi.js";
import { AddExpenseModal } from "../components/AddExpenseModal.jsx";
import { ErrorBanner } from "../components/ErrorBanner.jsx";
import { GroupAnalyticsPanel } from "../components/GroupAnalyticsPanel.jsx";
import { GroupChatPanel } from "../components/GroupChatPanel.jsx";
import { GroupRecurringPanel } from "../components/GroupRecurringPanel.jsx";
import { Navbar } from "../components/Navbar.jsx";
import { SettleUpModal } from "../components/SettleUpModal.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { formatPaiseToINR } from "../utils/currency.js";
import { createGroupSocket } from "../utils/socket.js";

export const GroupDetailPage = () => {
  const { id } = useParams();
  const groupId = Number(id);
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState("expenses");
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    totalCount: 0,
    totalPages: 1,
  });
  const [balancesData, setBalancesData] = useState({
    balances: [],
    simplifiedDebts: [],
    settlements: [],
  });
  const [messages, setMessages] = useState([]);
  const [activities, setActivities] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [recurringRules, setRecurringRules] = useState([]);
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState("");
  const [nudgeBanner, setNudgeBanner] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals & edit/reply states
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [selectedSuggestion, setSelectedSuggestion] = useState(null);
  const [replyExpense, setReplyExpense] = useState(null);

  // Member invite by email & shareable link states
  const [memberEmail, setMemberEmail] = useState("");
  const [addingMember, setAddingMember] = useState(false);
  const [memberNotice, setMemberNotice] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [generatingInvite, setGeneratingInvite] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Real-time typing indicators
  const [typingUsers, setTypingUsers] = useState([]);
  const socketRef = useRef(null);

  const loadGroupData = useCallback(
    async (pageNum = 1) => {
      try {
        const [groupRes, expRes, balRes, msgRes, actRes, anaRes, recRes] = await Promise.all([
          fetchGroupByIdApi(groupId),
          fetchGroupExpensesApi(groupId, pageNum, 10),
          fetchGroupBalancesApi(groupId),
          fetchGroupMessagesApi(groupId),
          fetchGroupActivityApi(groupId),
          fetchGroupAnalyticsApi(groupId),
          fetchGroupRecurringApi(groupId),
        ]);

        setGroup(groupRes.data.group);
        setExpenses(expRes.data.expenses || []);
        setPagination(expRes.data.pagination || { page: 1, limit: 10, totalCount: 0, totalPages: 1 });
        setBalancesData(balRes.data || { balances: [], simplifiedDebts: [], settlements: [] });
        setMessages(msgRes.data.messages || []);
        setActivities(actRes.data.activities || []);
        setAnalytics(anaRes.data || null);
        setRecurringRules(recRes.data.rules || []);
        setError(null);
      } catch (err) {
        setError({ message: err.message, errors: err.errors });
      } finally {
        setLoading(false);
      }
    },
    [groupId]
  );

  useEffect(() => {
    setLoading(true);
    loadGroupData(1);
  }, [loadGroupData]);

  // Real-time Socket.io room lifecycle
  useEffect(() => {
    if (!Number.isInteger(groupId) || groupId <= 0) return;

    const socket = createGroupSocket();
    socketRef.current = socket;

    const handleConnect = () => {
      socket.emit("join_group", groupId);
    };

    const handleNewMessage = (msg) => {
      if (!msg) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    };

    const handleGroupUpdated = () => {
      loadGroupData(pagination.page);
    };

    const handleUserTyping = ({ userId, userName }) => {
      if (!userId || userId === user?.id) return;
      setTypingUsers((prev) =>
        prev.some((u) => u.userId === userId) ? prev : [...prev, { userId, userName }]
      );
    };

    const handleUserStopTyping = ({ userId }) => {
      if (!userId) {
        setTypingUsers([]);
        return;
      }
      setTypingUsers((prev) => prev.filter((u) => u.userId !== userId));
    };

    socket.on("connect", handleConnect);
    socket.on("new_message", handleNewMessage);
    socket.on("group_updated", handleGroupUpdated);
    socket.on("user_typing", handleUserTyping);
    socket.on("user_stop_typing", handleUserStopTyping);

    return () => {
      socket.emit("leave_group", groupId);
      socket.off("connect", handleConnect);
      socket.off("new_message", handleNewMessage);
      socket.off("group_updated", handleGroupUpdated);
      socket.off("user_typing", handleUserTyping);
      socket.off("user_stop_typing", handleUserStopTyping);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [groupId, user?.id, loadGroupData, pagination.page]);

  const emitTyping = () => {
    socketRef.current?.emit("typing", { groupId, userName: user?.name });
  };

  const emitStopTyping = () => {
    socketRef.current?.emit("stop_typing", { groupId });
  };

  const handleDeleteExpense = async (exp) => {
    if (!window.confirm(`Delete expense "${exp.title}" (${formatPaiseToINR(exp.amount_paise)})?`)) {
      return;
    }
    try {
      await deleteExpenseApi(exp.id);
      await loadGroupData(pagination.page);
    } catch (err) {
      setError({ message: err.message });
    }
  };

  const handleOpenEdit = (exp) => {
    setEditingExpense(exp);
    setAddExpenseOpen(true);
  };

  const handleDiscussExpense = (exp) => {
    setReplyExpense(exp);
    setActiveTab("chat");
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!memberEmail.trim()) return;
    setAddingMember(true);
    setMemberNotice("");
    setError(null);
    try {
      await addGroupMemberApi(groupId, memberEmail.trim());
      setMemberEmail("");
      setMemberNotice("Member added to the group!");
      await loadGroupData(pagination.page);
    } catch (err) {
      setError({ message: err.message, errors: err.errors });
    } finally {
      setAddingMember(false);
    }
  };

  const handleGenerateInviteLink = async () => {
    setGeneratingInvite(true);
    setCopiedInvite(false);
    setError(null);
    try {
      const res = await createGroupInviteApi(groupId);
      const token = res.data.invite.token;
      const fullUrl = `${window.location.origin}/join/${token}`;
      setInviteUrl(fullUrl);
    } catch (err) {
      setError({ message: err.message });
    } finally {
      setGeneratingInvite(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setCopiedInvite(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b1120]">
        <Navbar />
        <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-slate-400">
          Loading group workspace...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b1120]">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400 mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Groups
            </Link>
            <h1 className="text-2xl font-extrabold text-slate-100">
              {group?.name || "Group"}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {group?.members?.length || 0} member{group?.members?.length === 1 ? "" : "s"} &bull;{" "}
              {pagination.totalCount} active expense{pagination.totalCount === 1 ? "" : "s"}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedSuggestion(null);
                setSettleModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-bold text-slate-100 transition hover:border-sky-500/60 hover:text-sky-300 cursor-pointer"
            >
              <Scale className="h-4 w-4 text-sky-400" />
              Record Settlement
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setAddExpenseOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>
          </div>
        </div>

        <ErrorBanner message={error?.message} errors={error?.errors} />

        {/* Navigation Tabs */}
        <div className="flex gap-2 overflow-x-auto border-b border-slate-800 pb-2 print:hidden">
          {[
            { id: "expenses", label: "Expenses", icon: Receipt, count: pagination.totalCount },
            { id: "chat", label: "Group Chat", icon: MessageSquare, count: messages.length },
            {
              id: "balances",
              label: "Balances & Settle Up",
              icon: Scale,
              count: balancesData.simplifiedDebts?.length || 0,
            },
            {
              id: "analytics",
              label: "Analytics & Export",
              icon: PieChart,
              count: analytics?.totalExpenses || 0,
            },
            {
              id: "recurring",
              label: "Recurring Bills",
              icon: CalendarClock,
              count: recurringRules.length,
            },
            {
              id: "members",
              label: "Members & Activity",
              icon: Users,
              count: group?.members?.length || 0,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200 border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: EXPENSES */}
        {activeTab === "expenses" && (
          <section className="space-y-3">
            {expenses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center">
                <Receipt className="mx-auto mb-3 h-8 w-8 text-slate-500" />
                <p className="text-sm font-bold text-slate-300">No expenses logged yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Add your first group bill and let SettleUp handle the math.
                </p>
              </div>
            ) : (
              expenses.map((exp) => {
                const canModify =
                  user?.id === exp.paid_by || user?.id === group?.created_by;

                return (
                  <div
                    key={exp.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 transition hover:border-slate-700"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-100">{exp.title}</h3>
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            {exp.category || "General"}
                          </span>
                          <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                            {exp.split_type}
                          </span>
                          {exp.currency_code && exp.currency_code !== "INR" && (
                            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                              {exp.currency_code} {((exp.original_amount_paise || 0) / 100).toFixed(2)}
                            </span>
                          )}
                          {exp.updated_at && exp.updated_at !== exp.created_at && (
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                              Edited
                            </span>
                          )}
                          {exp.receipt_url && (
                            <button
                              type="button"
                              onClick={() => setPreviewReceiptUrl(exp.receipt_url)}
                              className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                            >
                              <ImageIcon className="h-3 w-3" />
                              Receipt
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          Paid by{" "}
                          <span className="font-semibold text-slate-200">{exp.paid_by_name}</span>{" "}
                          &bull; {new Date(exp.created_at).toLocaleString()}
                        </p>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {exp.splits?.map((s) => (
                            <span
                              key={s.userId}
                              className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] text-slate-300"
                            >
                              {s.userName}:{" "}
                              <span className="font-semibold text-slate-100">
                                {formatPaiseToINR(s.owedPaise)}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2">
                        <span className="text-lg font-extrabold text-emerald-400">
                          {formatPaiseToINR(exp.amount_paise)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDiscussExpense(exp)}
                            title="Discuss in Group Chat"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:border-sky-500/50 cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            Discuss
                          </button>

                          {canModify && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(exp)}
                                title="Edit Expense"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteExpense(exp)}
                                title="Delete Expense"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:border-rose-500/50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-400">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => loadGroupData(pagination.page - 1)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => loadGroupData(pagination.page + 1)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: GROUP CHAT */}
        {activeTab === "chat" && (
          <GroupChatPanel
            groupId={groupId}
            messages={messages}
            replyExpense={replyExpense}
            onClearReply={() => setReplyExpense(null)}
            typingUsers={typingUsers}
            onEmitTyping={emitTyping}
            onEmitStopTyping={emitStopTyping}
            onMessageSent={(msg) => {
              setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
            }}
          />
        )}

        {/* TAB 3: BALANCES & SIMPLIFIED SETTLEMENTS */}
        {activeTab === "balances" && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Simplified Plan */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                Simplified Payment Plan
              </h2>
              {balancesData.simplifiedDebts?.length === 0 ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
                  <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-emerald-400" />
                  <p className="text-sm font-bold text-emerald-300">All settled up!</p>
                  <p className="text-xs text-slate-400 mt-1">No pending payments in this group.</p>
                </div>
              ) : (
                balancesData.simplifiedDebts?.map((d, idx) => (
                  <div
                    key={`${d.fromUserId}-${d.toUserId}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
                  >
                    <div className="text-sm">
                      <span className="font-bold text-rose-300">{d.fromName}</span>
                      <ArrowRight className="mx-2 inline h-4 w-4 text-slate-500" />
                      <span className="font-bold text-emerald-300">{d.toName}</span>
                      <p className="mt-1 text-xs font-extrabold text-slate-100">
                        {formatPaiseToINR(d.amountPaise)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {d.fromUserId !== user?.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            setNudgeBanner("");
                            try {
                              await sendNudgeApi(groupId, {
                                toUserId: d.fromUserId,
                                amountPaise: d.amountPaise,
                              });
                              setNudgeBanner(`Friendly nudge sent to ${d.fromName} in Group Chat!`);
                              await loadGroupData(pagination.page);
                            } catch (err) {
                              setError({ message: err.message });
                            }
                          }}
                          title="Send friendly reminder in Group Chat"
                          className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                        >
                          <BellRing className="h-3.5 w-3.5" />
                          Nudge
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSuggestion(d);
                          setSettleModalOpen(true);
                        }}
                        className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                      >
                        Settle Up
                      </button>
                    </div>
                  </div>
                ))
              )}

              {nudgeBanner && (
                <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300">
                  {nudgeBanner}
                </p>
              )}

              {/* Settlement History */}
              <div className="pt-3 space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <History className="h-3.5 w-3.5" />
                  Recorded Repayments ({balancesData.settlements?.length || 0})
                </h3>
                {balancesData.settlements?.length === 0 ? (
                  <p className="text-xs text-slate-500">No repayments recorded yet.</p>
                ) : (
                  balancesData.settlements?.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs"
                    >
                      <span className="text-slate-300">
                        <strong className="text-slate-100">{s.from_name}</strong> paid{" "}
                        <strong className="text-slate-100">{s.to_name}</strong>
                      </span>
                      <span className="font-bold text-emerald-400">
                        {formatPaiseToINR(s.amount_paise)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Net Balance Sheet */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                Member Net Balances
              </h2>
              {balancesData.balances?.map((b) => {
                const isPositive = b.netPaise > 0;
                const isNegative = b.netPaise < 0;
                return (
                  <div
                    key={b.userId}
                    className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-100">{b.name}</p>
                      <p className="text-[11px] text-slate-400">
                        Paid {formatPaiseToINR(b.totalPaidPaise)} &bull; Share{" "}
                        {formatPaiseToINR(b.totalOwedPaise)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-sm font-extrabold ${
                          isPositive
                            ? "text-emerald-400"
                            : isNegative
                              ? "text-rose-400"
                              : "text-slate-400"
                        }`}
                      >
                        {isPositive ? "+" : ""}
                        {formatPaiseToINR(b.netPaise)}
                      </span>
                      <p className="text-[10px] text-slate-500">
                        {isPositive ? "gets back" : isNegative ? "owes" : "settled"}
                      </p>
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        )}

        {/* TAB 3B: ANALYTICS & EXPORTS */}
        {activeTab === "analytics" && (
          <GroupAnalyticsPanel
            groupId={groupId}
            groupName={group?.name || "Group"}
            analytics={analytics}
          />
        )}

        {/* TAB 3C: RECURRING BILLS */}
        {activeTab === "recurring" && (
          <GroupRecurringPanel
            groupId={groupId}
            members={group?.members || []}
            rules={recurringRules}
            onChanged={() => loadGroupData(pagination.page)}
          />
        )}

        {/* TAB 4: MEMBERS, INVITE LINK & AUDIT TRAIL */}
        {activeTab === "members" && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Members + Invites */}
            <section className="space-y-4">
              {/* Shareable Invite Link Card */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link2 className="h-4 w-4 text-emerald-400" />
                    <h2 className="text-sm font-bold text-slate-100">Shareable Invite Link</h2>
                  </div>
                  <span className="text-[10px] text-slate-400">Expires in 48h</span>
                </div>
                <p className="text-xs text-slate-400">
                  Share this link on WhatsApp so friends can join this group in one click.
                </p>

                <button
                  type="button"
                  onClick={handleGenerateInviteLink}
                  disabled={generatingInvite}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {generatingInvite ? "Generating..." : "Generate Invite Link"}
                </button>

                {inviteUrl && (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 p-2.5">
                    <input
                      type="text"
                      readOnly
                      value={inviteUrl}
                      className="flex-1 bg-transparent text-xs text-emerald-300 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                    >
                      {copiedInvite ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Add Member by Email */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-100 mb-3">
                  <UserPlus className="h-4 w-4 text-emerald-400" />
                  Add Existing User by Email
                </h2>
                <form onSubmit={handleAddMember} className="flex gap-2">
                  <input
                    type="email"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="friend@example.com"
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={addingMember}
                    className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                  >
                    {addingMember ? "Adding..." : "Add"}
                  </button>
                </form>
                {memberNotice && (
                  <p className="mt-2 text-xs font-semibold text-emerald-400">{memberNotice}</p>
                )}
              </div>

              {/* Members Directory */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Group Members ({group?.members?.length || 0})
                </h3>
                {group?.members?.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-100">{m.name}</p>
                      <p className="text-xs text-slate-400">{m.email}</p>
                    </div>
                    <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                      {m.role}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Immutable Audit Trail */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-sky-400" />
                <h2 className="text-sm font-bold text-slate-100">
                  Group Activity Audit Trail ({activities.length})
                </h2>
              </div>
              <p className="text-xs text-slate-400">
                Permanent log of expenses added, edited, deleted, settlements, and joins.
              </p>

              {activities.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No activity logged yet.</p>
              ) : (
                <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                  {activities.map((act) => (
                    <div
                      key={act.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                          {act.action}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(act.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-200">{act.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Modals */}
      <AddExpenseModal
        open={addExpenseOpen}
        onClose={() => {
          setAddExpenseOpen(false);
          setEditingExpense(null);
        }}
        groupId={groupId}
        members={group?.members || []}
        expenseToEdit={editingExpense}
        onSaved={() => loadGroupData(pagination.page)}
      />

      <SettleUpModal
        open={settleModalOpen}
        onClose={() => {
          setSettleModalOpen(false);
          setSelectedSuggestion(null);
        }}
        groupId={groupId}
        members={group?.members || []}
        suggestion={selectedSuggestion}
        onSettled={() => loadGroupData(pagination.page)}
      />

      {previewReceiptUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewReceiptUrl("")}
        >
          <div
            className="max-w-lg w-full rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">Attached Receipt Photo</h3>
              <button
                type="button"
                onClick={() => setPreviewReceiptUrl("")}
                className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>
            <img
              src={previewReceiptUrl}
              alt="Expense receipt"
              className="max-h-[70vh] w-full rounded-xl object-contain bg-slate-950"
            />
          </div>
        </div>
      )}

      <footer className="mx-auto max-w-5xl px-4 pb-8 pt-4 text-center text-[11px] text-slate-500 print:hidden">
        <Link to="/privacy" className="hover:text-emerald-400">
          Privacy Policy
        </Link>
        {" • "}
        <Link to="/terms" className="hover:text-emerald-400">
          Terms
        </Link>
        {" • "}
        <Link to="/refund-policy" className="hover:text-emerald-400">
          Refund Policy
        </Link>
        {" • "}
        <Link to="/help" className="hover:text-emerald-400">
          Help &amp; Support
        </Link>
      </footer>
    </div>
  );
};
