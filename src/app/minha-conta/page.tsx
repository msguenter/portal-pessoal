"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function MinhaContaPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (newPassword.length < 12 || newPassword !== confirmation) {
      setError("A nova palavra-passe deve ter pelo menos 12 caracteres e as confirmações devem coincidir.");
      return;
    }
    setBusy(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user?.email) throw new Error("A sessão expirou. Inicie sessão novamente.");
      const { error: verifyError } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPassword });
      if (verifyError) throw new Error("A palavra-passe atual não está correta.");
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw new Error(updateError.message || "Não foi possível atualizar a palavra-passe.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setMessage("Palavra-passe alterada com sucesso.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível alterar a palavra-passe.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Conta pessoal</div>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Alterar palavra-passe</h1>
        <p className="mt-1 text-sm text-slate-500">Qualquer utilizador autenticado pode alterar a sua própria palavra-passe.</p>
      </div>
      <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <label className="block text-sm font-medium text-slate-700">Palavra-passe atual
          <input required type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Nova palavra-passe
          <input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Confirmar nova palavra-passe
          <input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <p className="text-xs text-slate-500">Mínimo de 12 caracteres. É necessário confirmar a palavra-passe atual.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => router.back()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">Cancelar</button>
          <button type="submit" disabled={busy || newPassword.length < 12 || newPassword !== confirmation || !currentPassword} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "A guardar..." : "Alterar palavra-passe"}</button>
        </div>
      </form>
    </div>
  );
}
