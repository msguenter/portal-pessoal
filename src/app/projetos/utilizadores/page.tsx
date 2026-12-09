"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type UserRow = { id: string; name: string; email: string; role: string | null; active: boolean };
const roleLabel: Record<string, string> = { administrator: "Administrador", manager: "Gestor", collaborator: "Colaborador" };

export default function ProjetosUtilizadoresPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/projetos/users", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar utilizadores.");
      setUsers(result.users || []);
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao carregar utilizadores."); }
  }

  useEffect(() => { void load(); }, []);

  async function remove(user: UserRow) {
    const confirmed = window.confirm(`Eliminar definitivamente a conta de ${user.name || user.email}? Esta ação não pode ser revertida.`);
    if (!confirmed) return;
    setBusy(user.id); setError(""); setMessage("");
    try {
      const response = await fetch("/api/projetos/users", {
        method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível eliminar o utilizador.");
      setMessage(result.message || "Utilizador eliminado.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Erro ao eliminar utilizador."); }
    finally { setBusy(""); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">ARCOS · Administração</div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Utilizadores do módulo Projetos</h1>
          <p className="mt-1 text-sm text-slate-500">Administradores e Gestores podem eliminar contas não administrativas.</p>
        </div>
        <button onClick={() => router.push("/projetos")} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Voltar aos projetos</button>
      </div>
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold">Contas existentes</div>
        {users.length === 0 ? <p className="p-5 text-sm text-slate-500">A carregar ou não existem utilizadores.</p> : <div className="divide-y divide-slate-100">
          {users.map((user) => <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="font-medium text-slate-900">{user.name || user.email}</div>
              <div className="text-xs text-slate-500">{user.email} · {roleLabel[user.role || ""] || "Sem perfil"} · {user.active ? "Ativo" : "Inativo"}</div>
            </div>
            {user.role === "administrator" ? <span className="text-xs font-semibold text-slate-500">Conta protegida</span> : <button disabled={busy === user.id} onClick={() => void remove(user)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">{busy === user.id ? "A eliminar..." : "Eliminar utilizador"}</button>}
          </div>)}
        </div>}
      </section>
      <p className="text-xs text-slate-500">As contas de Administrador são intocáveis. Não é possível eliminar a própria conta. A eliminação remove o acesso de autenticação e é registada na auditoria.</p>
    </div>
  );
}
