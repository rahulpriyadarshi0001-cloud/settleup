import { ArrowRight, Plus, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchMyGroupsApi } from "../api/groupApi.js";
import { CreateGroupModal } from "../components/CreateGroupModal.jsx";
import { ErrorBanner } from "../components/ErrorBanner.jsx";
import { LoadingSpinner } from "../components/LoadingSpinner.jsx";
import { Navbar } from "../components/Navbar.jsx";
import { formatPaiseToINR } from "../utils/currency.js";

export const DashboardPage = () => {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const loadGroups = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetchMyGroupsApi();
      setGroups(res.data.groups || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const totalOwedToYou = groups.reduce(
    (sum, g) => sum + ((g.my_balance_paise || 0) > 0 ? g.my_balance_paise : 0),
    0
  );
  const totalYouOwe = groups.reduce(
    (sum, g) => sum + ((g.my_balance_paise || 0) < 0 ? Math.abs(g.my_balance_paise) : 0),
    0
  );
  const overallNet = totalOwedToYou - totalYouOwe;

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-8">
        {/* Overall Net Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-8">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Overall Net</p>
            <p
              className={`mt-1 text-2xl font-extrabold ${
                overallNet > 0
                  ? "text-emerald-400"
                  : overallNet < 0
                  ? "text-rose-400"
                  : "text-slate-200"
              }`}
            >
              {overallNet >= 0 ? "+" : "-"}
              {formatPaiseToINR(Math.abs(overallNet))}
            </p>
            <p className="mt-1 text-xs text-slate-500">Across {groups.length} group(s)</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              You Are Owed
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-400">
              {formatPaiseToINR(totalOwedToYou)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Total receivable from friends</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">You Owe</p>
            <p className="mt-1 text-2xl font-extrabold text-rose-400">
              {formatPaiseToINR(totalYouOwe)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Total payable across groups</p>
          </div>
        </div>

        {/* Groups Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Your Groups</h1>
            <p className="text-sm text-slate-400">Select a group to add expenses or settle debts</p>
          </div>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Group
          </button>
        </div>

        <ErrorBanner message={error} />

        {loading ? (
          <LoadingSpinner label="Loading your groups..." />
        ) : groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-10 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-500" />
            <h2 className="mt-3 text-base font-bold text-slate-200">No groups yet</h2>
            <p className="mt-1 text-sm text-slate-400">
              Create your first group (e.g. Goa Trip or Flat Expenses) to start splitting bills.
            </p>
            <button
              onClick={() => setModalOpen(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create First Group
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {groups.map((g) => {
              const bal = g.my_balance_paise || 0;
              return (
                <Link
                  key={g.id}
                  to={`/groups/${g.id}`}
                  className="group rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-emerald-500/50 hover:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-slate-100 group-hover:text-emerald-400">
                        {g.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {g.member_count || 1} member(s) • Your role:{" "}
                        <span className="capitalize font-semibold text-slate-300">{g.role}</span>
                      </p>
                    </div>
                    <ArrowRight className="h-5 w-5 text-slate-500 transition group-hover:translate-x-1 group-hover:text-emerald-400" />
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-sm">
                    <span className="text-slate-400">Your net balance</span>
                    <span
                      className={`font-bold ${
                        bal > 0
                          ? "text-emerald-400"
                          : bal < 0
                          ? "text-rose-400"
                          : "text-slate-400"
                      }`}
                    >
                      {bal > 0
                        ? `Owed ${formatPaiseToINR(bal)}`
                        : bal < 0
                        ? `You owe ${formatPaiseToINR(Math.abs(bal))}`
                        : "Settled up"}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>

      <CreateGroupModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => loadGroups()}
      />
    </div>
  );
};
