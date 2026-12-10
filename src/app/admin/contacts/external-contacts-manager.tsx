"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Contact = { id: string; nome: string; email: string; empresa: string | null; ativo: boolean };

const fieldClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const buttonClass = "rounded-lg px-3 py-2 text-sm font-medium";

export default function ExternalContactsManager() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadContacts() {
    setLoading(true);
    setError("");
    const { data, error: loadError } = await supabase
      .from("projeto_contactos_externos")
      .select("id,nome,email,empresa,ativo")
      .order("nome");
    if (loadError) setError(loadError.message);
    else setContacts((data || []) as Contact[]);
    setLoading(false);
  }

  useEffect(() => { void loadContacts(); }, []);

  function resetForm() {
    setEditingId("");
    setName("");
    setEmail("");
    setCompany("");
  }

  function editContact(contact: Contact) {
    setEditingId(contact.id);
    setName(contact.nome);
    setEmail(contact.email);
    setCompany(contact.empresa || "");
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveContact(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    const payload = {
      nome: name.trim(),
      email: email.trim().toLowerCase(),
      empresa: company.trim() || null,
    };
    let saveError: { code?: string; message: string } | null = null;
    if (editingId) {
      const { error: updateError } = await supabase.from("projeto_contactos_externos").update(payload).eq("id", editingId);
      saveError = updateError;
    } else {
      const { error: insertError } = await supabase.from("projeto_contactos_externos").insert(payload);
      saveError = insertError;
    }
    if (saveError) {
      setError(saveError.code === "23505" ? "Já existe um contacto com este email." : saveError.message);
    } else {
      setMessage(editingId ? "Contacto atualizado." : "Contacto criado.");
      resetForm();
      await loadContacts();
    }
    setSaving(false);
  }

  async function toggleActive(contact: Contact) {
    setError("");
    setMessage("");
    const { error: updateError } = await supabase
      .from("projeto_contactos_externos")
      .update({ ativo: !contact.ativo })
      .eq("id", contact.id);
    if (updateError) setError(updateError.message);
    else {
      setMessage(contact.ativo ? "Contacto desativado. Mantém-se no histórico dos projetos." : "Contacto reativado.");
      await loadContacts();
    }
  }

  const visibleContacts = contacts.filter((contact) => showInactive || contact.ativo);

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">ARCOS · Administração</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Contactos externos</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Diretório central de pessoas externas à equipa do Portal. Os contactos ativos ficam disponíveis no campo Responsável dos projetos e podem receber emails individuais do coordenador.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold">{editingId ? "Editar contacto" : "Novo contacto externo"}</h2>
        <form onSubmit={saveContact} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <label className="text-xs font-medium text-slate-600">Nome
            <input required className={fieldClass + " mt-1"} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome completo" />
          </label>
          <label className="text-xs font-medium text-slate-600">Email
            <input required type="email" className={fieldClass + " mt-1"} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.pt" />
          </label>
          <label className="text-xs font-medium text-slate-600">Empresa
            <input className={fieldClass + " mt-1"} value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Opcional" />
          </label>
          <div className="flex items-end gap-2">
            <button disabled={saving} className={buttonClass + " flex-1 bg-slate-900 text-white disabled:opacity-50"}>{saving ? "A guardar..." : editingId ? "Guardar alterações" : "Adicionar contacto"}</button>
            {editingId && <button type="button" onClick={resetForm} className={buttonClass + " border border-slate-300 text-slate-700"}>Cancelar</button>}
          </div>
        </form>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div><h2 className="text-sm font-semibold">Diretório de contactos</h2><p className="mt-1 text-xs text-slate-500">{contacts.filter((c) => c.ativo).length} ativos · {contacts.length} no total</p></div>
          <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Mostrar inativos</label>
        </div>
        {loading ? <p className="p-5 text-sm text-slate-500">A carregar contactos...</p> : visibleContacts.length === 0 ? <p className="p-5 text-sm text-slate-500">Ainda não existem contactos para apresentar.</p> : (
          <div className="divide-y divide-slate-100">
            {visibleContacts.map((contact) => (
              <div key={contact.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-slate-900">{contact.nome}</strong><span className={contact.ativo ? "rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700" : "rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500"}>{contact.ativo ? "Ativo" : "Inativo"}</span></div>
                  <p className="mt-1 text-xs text-slate-600">{contact.email}</p>
                  {contact.empresa && <p className="mt-0.5 text-xs text-slate-500">{contact.empresa}</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  <button onClick={() => editContact(contact)} className={buttonClass + " border border-slate-300 text-slate-700 hover:bg-slate-50"}>Editar</button>
                  <button onClick={() => void toggleActive(contact)} className={buttonClass + (contact.ativo ? " border border-amber-300 text-amber-800 hover:bg-amber-50" : " border border-emerald-300 text-emerald-800 hover:bg-emerald-50")}>{contact.ativo ? "Desativar" : "Reativar"}</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
