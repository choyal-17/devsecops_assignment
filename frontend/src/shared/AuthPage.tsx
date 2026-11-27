import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { ApiError } from "./api";
import { useAuth } from "./auth";

export default function Auth({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const fieldErr = (k: string) =>
    err?.details?.find((d) => d.field === k)?.message;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const u =
        mode === "login"
          ? await login(f.email, f.password)
          : await register(f.name, f.email, f.password);
      nav(u.role === "customer" ? "/" : "/staff");
    } catch (x: any) {
      setErr(x);
    } finally {
      setBusy(false);
    }
  }

  const fill = (email: string, password: string) => {
    setErr(null);
    setF({ ...f, email, password });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8fafc] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-lg font-bold text-white shadow-xs">
            S
          </span>
          <h1 className="mt-3 text-xl font-bold text-slate-900">SupportMate</h1>
          <p className="mt-1 text-sm text-slate-500">
            {mode === "login"
              ? "Sign in to your account"
              : "Create your account"}
          </p>
        </div>

        <form
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          onSubmit={submit}
          noValidate
        >
          {err && !err.details?.length && (
            <div
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              role="alert"
            >
              {err.message}
            </div>
          )}

          <div className="space-y-3.5">
            {mode === "register" && (
              <div>
                <input
                  value={f.name}
                  onChange={(e) => setF({ ...f, name: e.target.value })}
                  autoComplete="name"
                  placeholder="Full name"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
                {fieldErr("name") && (
                  <p className="mt-1 text-xs text-red-600">
                    {fieldErr("name")}
                  </p>
                )}
              </div>
            )}

            <div>
              <input
                type="email"
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
                autoComplete="email"
                placeholder="Email address"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
              {fieldErr("email") && (
                <p className="mt-1 text-xs text-red-600">{fieldErr("email")}</p>
              )}
            </div>

            <div className="relative">
              <input
                type={showPw ? "text" : "password"}
                value={f.password}
                onChange={(e) => setF({ ...f, password: e.target.value })}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                placeholder="Password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-10 pl-3.5 text-sm text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                aria-label={showPw ? "Hide password" : "Show password"}
                className="absolute top-2.5 right-3 rounded-lg p-1 text-slate-400 hover:text-slate-600"
              >
                {showPw ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
              {fieldErr("password") && (
                <p className="mt-1 text-xs text-red-600">
                  {fieldErr("password")}
                </p>
              )}
            </div>

            <button
              className="w-full rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50"
              disabled={busy}
            >
              {busy
                ? "Please wait…"
                : mode === "login"
                ? "Sign in"
                : "Create account"}
            </button>
          </div>

          <p className="mt-4 text-center text-xs text-slate-500">
            {mode === "login" ? (
              <>
                New here?{" "}
                <Link
                  to="/register"
                  className="font-semibold text-teal-600 hover:underline"
                >
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <Link
                  to="/login"
                  className="font-semibold text-teal-600 hover:underline"
                >
                  Sign in
                </Link>
              </>
            )}
          </p>

          {mode === "login" && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2 text-[11px] font-medium text-slate-400">
                Demo accounts
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => fill("ayushi@example.com", "Customer@123")}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700"
                >
                  Ayushi
                </button>
                <button
                  type="button"
                  onClick={() => fill("ayush@example.com", "Customer@123")}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700"
                >
                  Ayush
                </button>
                <button
                  type="button"
                  onClick={() =>
                    fill("khushal@support.example.com", "Staff@12345")
                  }
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-500 hover:bg-teal-50 hover:text-teal-700"
                >
                  Khushal (Staff)
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
