"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type ResetDiagnostic = { message: string; code?: string; status?: number };

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<ResetDiagnostic | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const redirectTo = new URL("/auth/callback?next=/auth/update-password", window.location.origin).toString();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
      if (resetError) {
        const authError = resetError as Error & { code?: string; status?: number };
        setError({
          message: authError.message || "Erro sem mensagem devolvida pelo serviço.",
          code: authError.code,
          status: authError.status,
        });
        return;
      }
      setMessage("Se o endereço estiver associado a uma conta, receberás um email com as instruções de recuperação.");
    } catch (caught: unknown) {
      const authError = caught instanceof Error ? caught : new Error("Erro inesperado ao enviar o pedido.");
      setError({ message: authError.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Recuperar palavra-passe</h1>
        <p className="mt-1 mb-6 text-sm text-slate-500">Indica o email associado à tua conta.</p>
        {message && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        {error && (
          <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <p className="font-semibold">Não foi possível enviar o pedido.</p>
            <p className="mt-1 break-words">{error.message}</p>
            {(error.code || error.status) && (
              <p className="mt-2 text-xs">
                {error.code ? `Código: ${error.code}` : ""}
                {error.code && error.status ? " · " : ""}
                {error.status ? `HTTP: ${error.status}` : ""}
              </p>
            )}
            <p className="mt-2 text-xs">Envia esta mensagem para diagnóstico. Não partilhes links completos nem tokens.</p>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">Email</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-slate-500" />
          </div>
          <button type="submit" disabled={loading} className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
            {loading ? "A enviar..." : "Enviar instruções"}
          </button>
        </form>
        <div className="mt-4 text-center"><Link href="/login" className="text-sm text-slate-600 underline underline-offset-4">Voltar ao início de sessão</Link></div>
      </div>
    </div>
  );
}
