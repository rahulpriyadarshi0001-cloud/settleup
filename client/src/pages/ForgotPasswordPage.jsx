import { ArrowLeft, KeyRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { forgotPasswordApi } from "../api/authApi.js";
import { ErrorBanner } from "../components/ErrorBanner.jsx";

export const ForgotPasswordPage = () => {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [devResetToken, setDevResetToken] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setStatusMessage("");
    setDevResetToken("");

    if (!email.trim()) {
      setError({ message: "Please enter your account email." });
      return;
    }

    setSubmitting(true);
    try {
      const res = await forgotPasswordApi(email.trim());
      setStatusMessage(
        res.message ||
          "If an account with that email exists, a password reset link has been generated."
      );
      if (res.data?.devResetToken) {
        setDevResetToken(res.data.devResetToken);
      }
    } catch (err) {
      setError({ message: err.message, errors: err.errors });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b1120] px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-7 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white shadow">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-100">Reset your password</h1>
          <p className="mt-1 text-sm text-slate-400">
            Enter your email address and we will generate a one-time reset link.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={error?.message} errors={error?.errors} />

          {statusMessage && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
              <p className="font-semibold">{statusMessage}</p>
              {devResetToken && (
                <div className="mt-2 border-t border-emerald-500/20 pt-2">
                  <p className="text-emerald-300/90 mb-1">
                    Dev Mode Reset Link (no SMTP configured):
                  </p>
                  <Link
                    to={`/reset-password/${devResetToken}`}
                    className="inline-block rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    Open Reset Password Page
                  </Link>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rahul@example.com"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Generating link..." : "Send Reset Link"}
          </button>
        </form>

        <div className="mt-5 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-emerald-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};
