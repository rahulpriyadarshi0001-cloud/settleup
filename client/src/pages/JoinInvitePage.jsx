import { Users, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { acceptInviteApi, fetchInvitePreviewApi } from "../api/groupApi.js";
import { ErrorBanner } from "../components/ErrorBanner.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export const JoinInvitePage = () => {
  const { token } = useParams();
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const loadPreview = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchInvitePreviewApi(token);
        if (active) {
          setInvite(res.data.invite);
        }
      } catch (err) {
        if (active) {
          setError({ message: err.message });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPreview();
    return () => {
      active = false;
    };
  }, [token]);

  const handleJoin = async () => {
    setJoining(true);
    setError(null);
    try {
      const res = await acceptInviteApi(token);
      navigate(`/groups/${res.data.groupId}`, { replace: true });
    } catch (err) {
      setError({ message: err.message });
      setJoining(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b1120] px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-7 shadow-2xl">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white shadow">
            <Wallet className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-100">SettleUp Group Invite</h1>
        </div>

        <ErrorBanner message={error?.message} />

        {loading || authLoading ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Checking invite link...
          </div>
        ) : invite ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                You are invited to join
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-100">{invite.groupName}</h2>
              <div className="mt-3 flex items-center justify-center gap-4 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-sky-400" />
                  {invite.memberCount} member{invite.memberCount === 1 ? "" : "s"}
                </span>
                <span>Invited by {invite.invitedByName}</span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Expires {new Date(invite.expiresAt).toLocaleString()}
              </p>
            </div>

            {user ? (
              <div className="space-y-3">
                <p className="text-center text-xs text-slate-400">
                  Signed in as <span className="font-semibold text-slate-200">{user.email}</span>
                </p>
                <button
                  type="button"
                  onClick={handleJoin}
                  disabled={joining}
                  className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                  {joining ? "Joining group..." : `Join "${invite.groupName}"`}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-center text-xs text-slate-400">
                  Sign in or create an account to accept this group invite.
                </p>
                <Link
                  to="/login"
                  state={{ from: location }}
                  className="block w-full rounded-xl bg-emerald-500 py-2.5 text-center text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  Sign In to Join
                </Link>
                <Link
                  to="/register"
                  state={{ from: location }}
                  className="block w-full rounded-xl border border-slate-700 bg-slate-800/70 py-2.5 text-center text-sm font-bold text-slate-100 transition hover:border-slate-600"
                >
                  Create Free Account
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center mt-4">
            <Link to="/" className="text-xs font-semibold text-emerald-400 hover:underline">
              Go to Dashboard
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
