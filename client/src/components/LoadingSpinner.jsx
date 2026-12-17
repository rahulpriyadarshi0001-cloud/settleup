import { Loader2 } from "lucide-react";

export const LoadingSpinner = ({ label = "Loading..." }) => (
  <div className="flex flex-col items-center justify-center py-12 text-slate-400">
    <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
    <p className="mt-3 text-sm font-medium">{label}</p>
  </div>
);
