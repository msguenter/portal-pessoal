"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

export default function InitialAdminSetupPage() {
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/bootstrap-admin", {
        method: "POST",
        headers: { "x-initial-admin-secret": secret },
      });
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Não foi possível executar a configuração inicial.");
        return;
      }

      setSecret("");
      setMessage(result.message || "Convite enviado.");
    } catch {
      setError("Não foi possível contactar o servidor. Tenta novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md items-center">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Configuração inicial</h1>
        <p className="mt-2 mb-6 text-sm text-slate-600">
          Esta operação envia um único convite para a primeira conta Administrador do Portal Pessoal.
          Só funciona enquanto o projeto não tiver utilizadores nem perfis.
        </p>

        {message && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="setup-secret" className="mb-1.5 block text-sm font-medium text-slate-700">Código de configuração</label>
            <input
              id="setup-secret"
              type="password"
              autoComplete="off"
              required
              minLength={32}
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-slate-500"
            />
          </div>
          <button type="submit" disabled={loading || secret.length < 32} className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
            {loading ? "A preparar convite..." : "Enviar convite inicial"}
          </button>
        </form>

        <div className="mt-4 text-center">
          <Link href="/login" className="text-sm text-slate-600 underline underline-offset-4">Voltar ao início de sessão</Link>
        </div>
      </div>
    </div>
  );
}
