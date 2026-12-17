import { AlertCircle } from "lucide-react";

export const ErrorBanner = ({ message, errors = [] }) => {
  if (!message) return null;

  return (
    <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
        <div className="space-y-1">
          <p className="font-semibold">{message}</p>
          {errors.length > 0 && (
            <ul className="list-disc pl-4 text-xs text-rose-300">
              {errors.map((err, idx) => (
                <li key={idx}>
                  {err.field ? <span className="font-semibold">{err.field}: </span> : null}
                  {err.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
