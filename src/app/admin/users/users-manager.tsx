"use client";

import { FormEvent, useEffect, useState } from "react";

type Role = "administrator" | "manager" | "collaborator";
type UserRow = {
  id: string;
  email: string;
  displayName: string;
  role: Role | null;
  isActive: boolean;
  createdAt: string;
  emailConfirmed: boolean;
  moduleKeys: string[];
};

const roleLabels: Record<Role, string> = {
  administrator: "Administrador",
  manager: "Gestor",
  collaborator: "Colaborador",
};
const moduleLabels: Record<string, string> = {
  saude: "Saúde",
  obra: "Obra",
  investimentos_br: "Investimentos Brasil",
  financas: "Finanças",
  planos: "Planos",
  viagens: "Viagens",
};

export default function UsersManager({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [newRole, setNewRole] = useState<Role>("collaborator");
  const [inviting, setInviting] = useState(false);
  const [passwordUserId, setPasswordUserId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);

  async function loadUsers() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar os utilizadores.");
      setUsers(result.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar utilizadores.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadUsers(); }, []);

  function updateLocal(id: string, patch: Partial<UserRow>) {
    setUsers((current) => current.map((user) => user.id === id ? { ...user, ...patch } : user));
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviting(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, displayName, role: newRole }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível enviar o convite.");
      setMessage(result.message);
      setEmail("");
      setDisplayName("");
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao enviar convite.");
    } finally {
      setInviting(false);
    }
  }

  async function save(user: UserRow) {
    setSavingId(user.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          displayName: user.displayName,
          role: user.role,
          isActive: user.isActive,
          moduleKeys: user.moduleKeys,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível guardar as alterações.");
      setMessage(result.message);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao guardar alterações.");
    } finally {
      setSavingId("");
    }
  }

  async function changePassword(user: UserRow) {
    setError("");
    setMessage("");
    if (newPassword.length < 12 || newPassword !== confirmPassword) {
      setError("A palavra-passe deve ter pelo menos 12 caracteres e ambas as entradas devem coincidir.");
      return;
    }
    setResettingPassword(true);
    try {
      const response = await fetch("/api/admin/users/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, password: newPassword, confirmation: confirmPassword }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível alterar a palavra-passe.");
      setMessage(result.message || "Palavra-passe alterada.");
      setPasswordUserId("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao alterar a palavra-passe.");
    } finally {
      setResettingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Gestão de utilizadores</h1>
        <p className="mt-1 text-sm text-slate-500">Convida utilizadores, define perfis e gere o acesso aos módulos.</p>
      </div>

      {message && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-900">Convidar utilizador</h2>
        <form onSubmit={invite} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <label className="text-sm text-slate-600">Nome
            <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="text-sm text-slate-600">Email
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="text-sm text-slate-600">Perfil
            <select value={newRole} onChange={(e) => setNewRole(e.target.value as Role)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="administrator">Administrador</option>
              <option value="manager">Gestor</option>
              <option value="collaborator">Colaborador</option>
            </select>
          </label>
          <div className="flex items-end">
            <button disabled={inviting} className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">
              {inviting ? "A enviar..." : "Enviar convite"}
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs text-slate-500">O utilizador recebe um email para definir a palavra-passe. O envio depende da configuração SMTP e dos limites do Supabase.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Utilizadores existentes</h2>
          <button onClick={() => void loadUsers()} className="text-sm font-medium text-slate-600 underline underline-offset-4">Atualizar lista</button>
        </div>
        {loading ? <p className="p-5 text-sm text-slate-500">A carregar utilizadores...</p> : users.length === 0 ? <p className="p-5 text-sm text-slate-500">Não existem utilizadores.</p> : (
          <div className="divide-y divide-slate-200">
            {users.map((user) => (
              <div key={user.id} className="space-y-4 p-5">
                <div className="flex flex-col justify-between gap-2 md:flex-row md:items-center">
                  <div>
                    <p className="font-medium text-slate-900">{user.email}</p>
                    <p className="text-xs text-slate-500">{user.emailConfirmed ? "Email confirmado" : "Convite pendente"} · Criado em {new Date(user.createdAt).toLocaleDateString("pt-PT")}</p>
                  </div>
                  <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${user.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                    {user.isActive ? "Ativo" : "Desativado"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <label className="text-sm text-slate-600">Nome
                    <input value={user.displayName} onChange={(e) => updateLocal(user.id, { displayName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="text-sm text-slate-600">Perfil
                    <select value={user.role ?? "collaborator"} onChange={(e) => updateLocal(user.id, { role: e.target.value as Role })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
                    <input type="checkbox" checked={user.isActive} disabled={user.id === currentUserId} onChange={(e) => updateLocal(user.id, { isActive: e.target.checked })} />
                    Conta ativa
                  </label>
                </div>

                {user.role === "manager" && (
                  <fieldset className="rounded-lg border border-slate-200 p-3">
                    <legend className="px-1 text-xs font-semibold text-slate-600">Acesso adicional a módulos</legend>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {Object.entries(moduleLabels).map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2 text-sm text-slate-700">
                          <input type="checkbox" checked={user.moduleKeys.includes(key)} onChange={(e) => updateLocal(user.id, { moduleKeys: e.target.checked ? [...user.moduleKeys, key] : user.moduleKeys.filter((item) => item !== key) })} />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                <div className="flex justify-end">
                  <button onClick={() => void save(user)} disabled={savingId === user.id || !user.role || !user.displayName.trim()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    {savingId === user.id ? "A guardar..." : "Guardar alterações"}
                  </button>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  {passwordUserId !== user.id ? (
                    <button type="button" onClick={() => { setPasswordUserId(user.id); setNewPassword(""); setConfirmPassword(""); setError(""); setMessage(""); }} className="text-sm font-medium text-slate-700 underline underline-offset-4">
                      Alterar palavra-passe
                    </button>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 md:grid-cols-3">
                      <label className="text-sm text-slate-600">Nova palavra-passe
                        <input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                      </label>
                      <label className="text-sm text-slate-600">Confirmar palavra-passe
                        <input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                      </label>
                      <div className="flex items-end gap-2">
                        <button type="button" disabled={resettingPassword || newPassword.length < 12 || newPassword !== confirmPassword} onClick={() => void changePassword(user)} className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                          {resettingPassword ? "A alterar..." : "Guardar senha"}
                        </button>
                        <button type="button" disabled={resettingPassword} onClick={() => { setPasswordUserId(""); setNewPassword(""); setConfirmPassword(""); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700">
                          Cancelar
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 md:col-span-3">Mínimo de 12 caracteres. A alteração é imediata e não envia email.</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
