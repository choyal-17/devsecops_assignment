import { useState } from "react";
import { Check, X } from "lucide-react";
import { api, ApiError } from "../shared/api";

export default function DecisionPanel({
  escalationId,
  amount,
  onDone,
}: {
  escalationId: number;
  amount?: number | null;
  onDone: () => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  async function go(decision: string) {
    setBusy(decision);
    setErr(null);
    try {
      await api(`/api/staff/escalations/${escalationId}/decision`, {
        method: "POST",
        body: { decision, note: note || null },
      });
      setConfirm(null);
      onDone();
    } catch (x: any) {
      setErr(x);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-4 border-t border-dashed border-slate-200 pt-4">
      <label className="block text-sm font-semibold text-slate-700">
        Note to customer / internal record
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder='Required for "Request more info"; shown to the customer on reject.'
          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
      </label>

      {err && (
        <div
          className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          role="alert"
        >
          {err.message}
        </div>
      )}

      {confirm ? (
        <div
          className={`mt-3 flex flex-wrap items-center gap-2 rounded-xl p-3 ring-1 ${
            confirm === "approve"
              ? "bg-green-50 ring-green-200"
              : "bg-red-50 ring-red-200"
          }`}
        >
          <span className="mr-auto text-sm font-medium text-slate-900">
            {confirm === "approve"
              ? `Accept and refund ${
                  amount ? "₹" + amount.toLocaleString("en-IN") : "this request"
                }?`
              : "Reject this request?"}
          </span>
          <button
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold text-white transition disabled:opacity-50 ${
              confirm === "approve"
                ? "bg-green-600 hover:bg-green-700"
                : "bg-red-600 hover:bg-red-700"
            }`}
            disabled={!!busy}
            onClick={() => go(confirm)}
          >
            {busy ? "Saving…" : "Confirm"}
          </button>
          <button
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            onClick={() => setConfirm(null)}
          >
            Back
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-green-700"
            onClick={() => setConfirm("approve")}
          >
            <Check className="h-4 w-4" />
            Accept / Approve
          </button>
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700"
            onClick={() => setConfirm("reject")}
          >
            <X className="h-4 w-4" />
            Reject
          </button>
          <button
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!note.trim() || !!busy}
            onClick={() => go("more_info")}
            title={note.trim() ? "" : "Add a note first"}
          >
            Request more info
          </button>
        </div>
      )}
    </div>
  );
}
