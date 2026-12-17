import { Link } from "react-router-dom";

export const NotFoundPage = () => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-[#0b1120] px-4 text-center text-slate-100">
    <h1 className="text-5xl font-extrabold text-emerald-400">404</h1>
    <p className="mt-2 text-lg font-semibold">Page not found</p>
    <Link
      to="/"
      className="mt-5 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
    >
      Go to Dashboard
    </Link>
  </div>
);
