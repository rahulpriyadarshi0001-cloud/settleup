import { HelpCircle, LogOut, Smartphone, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { ProfileSettingsModal } from "./ProfileSettingsModal.jsx";

export const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0b1120]/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5">
          <Link to="/" className="flex items-center gap-2.5 text-slate-100 hover:opacity-90">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-500 text-white shadow">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight">SettleUp</span>
              <span className="ml-2 hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-400 sm:inline-block">
                v2.5 Pro
              </span>
            </div>
          </Link>

          {user && (
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-sky-500/50 hover:text-sky-300 cursor-pointer"
                title="Set your UPI ID for 1-Tap Pay QR"
              >
                <Smartphone className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">{user.upi_id ? "UPI Linked" : "Add UPI"}</span>
              </button>

              <Link
                to="/help"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <HelpCircle className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Help</span>
              </Link>

              <div className="hidden text-right md:block">
                <p className="text-sm font-semibold text-slate-100">{user.name}</p>
                <p className="text-xs text-slate-400">{user.email}</p>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-rose-500/50 hover:text-rose-300 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <ProfileSettingsModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
};
