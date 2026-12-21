'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Registro = {
  id: string;
  tipo: 'bloqueio' | 'decisao';
  titulo: string;
  descricao: string | null;
  impacto: string | null;
  responsavel: string | null;
  data_limite: string | null;
  plano_recuperacao: string | null;
  estado: string;
  created_at: string;
};

const ESTADOS = ['Aberto', 'Em análise', 'Em resolução', 'Resolvido', 'Cancelado'];

export default function ProjetoBloqueiosDecisoes({
  projetoId,
  equipa,
  isCollaborator,
}: {
  projetoId: string;
  equipa: { id: string; nome: string }[];
  isCollaborator: boolean;
}) {
  const [registos, setRegistos] = useState<Registro[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    tipo: 'bloqueio' as 'bloqueio' | 'decisao',
    titulo: '',
    descricao: '',
    impacto: '',
    responsavel: '',
    data_limite: '',
    plano_recuperacao: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from('projeto_bloqueios_decisoes')
      .select('*')
      .eq('projeto_id', projetoId)
      .order('created_at', { ascending: false });
    if (loadError) setError(loadError.message);
    else setRegistos((data || []) as Registro[]);
    setLoading(false);
  }, [projetoId]);

  useEffect(() => { load(); }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const { data: { user } } = await supabase.auth.getUser();
    const { error: insertError } = await supabase.from('projeto_bloqueios_decisoes').insert({
      ...form,
      projeto_id: projetoId,
      criado_por: user?.id || null,
      descricao: form.descricao || null,
      impacto: form.impacto || null,
      responsavel: form.responsavel || null,
      data_limite: form.data_limite || null,
      plano_recuperacao: form.plano_recuperacao || null,
    });
    if (insertError) setError(insertError.message);
    else {
      setForm({ tipo: 'bloqueio', titulo: '', descricao: '', impacto: '', responsavel: '', data_limite: '', plano_recuperacao: '' });
      setShowForm(false);
      await load();
    }
    setSaving(false);
  }

  async function updateEstado(item: Registro, estado: string) {
    setError('');
    const { error: updateError } = await supabase
      .from('projeto_bloqueios_decisoes')
      .update({ estado, updated_at: new Date().toISOString() })
      .eq('id', item.id);
    if (updateError) setError(updateError.message);
    else await load();
  }

  const ativos = registos.filter((item) => !['Resolvido', 'Cancelado'].includes(item.estado));
  const fechados = registos.filter((item) => ['Resolvido', 'Cancelado'].includes(item.estado));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Bloqueios & Decisões</h2>
          <p className="text-sm text-slate-500">Regista impedimentos, decisões necessárias e respetivas ações de resolução.</p>
        </div>
        <button onClick={() => setShowForm((value) => !value)} className="rounded-lg bg-slate-950 px-3 py-2 text-sm font-medium text-white hover:bg-slate-900">
          {showForm ? 'Cancelar' : '+ Registar ocorrência'}
        </button>
      </div>

      {error && <div className="rounded-lg border border-rose-300 bg-rose-100 p-3 text-sm text-rose-600">{error}</div>}

      {showForm && (
        <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-slate-300 bg-white p-4 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            {!isCollaborator && (
              <label className="text-xs font-medium text-slate-600">
                Tipo
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as 'bloqueio' | 'decisao' })} className="mt-1 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm">
                  <option value="bloqueio">Bloqueio / Impedimento</option>
                  <option value="decisao">Decisão pendente</option>
                </select>
              </label>
            )}
            <label className="text-xs font-medium text-slate-600 sm:col-span-2">
              Título
              <input required maxLength={180} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Ex.: Aguardar validação do Dono de Obra" className="mt-1 w-full rounded-lg border border-slate-400 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-medium text-slate-600 sm:col-span-2">
              Descrição
              <textarea rows={3} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-400 px-3 py-2 text-sm" placeholder="O que está a impedir o avanço ou que decisão é necessária?" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Impacto no projeto
              <textarea rows={2} value={form.impacto} onChange={(e) => setForm({ ...form, impacto: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-400 px-3 py-2 text-sm" placeholder="Impacto em prazo, custo ou entregável" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Responsável pela resolução
              <select value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm">
                <option value="">Por atribuir</option>
                {equipa.map((member) => <option key={member.id} value={member.nome}>{member.nome}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">
              Data limite
              <input type="date" value={form.data_limite} onChange={(e) => setForm({ ...form, data_limite: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-400 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Plano de recuperação / Próxima ação
              <textarea rows={2} value={form.plano_recuperacao} onChange={(e) => setForm({ ...form, plano_recuperacao: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-400 px-3 py-2 text-sm" placeholder="Ação concreta para desbloquear a situação" />
            </label>
          </div>
          <button disabled={saving} type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {saving ? 'A guardar…' : 'Guardar ocorrência'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="rounded-lg border border-slate-200 p-4 text-sm text-slate-500">A carregar registos…</p>
      ) : ativos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-400 bg-white p-6 text-center text-sm text-slate-500">Não existem bloqueios ou decisões em aberto.</div>
      ) : (
        <div className="space-y-3">
          {ativos.map((item) => (
            <article key={item.id} className="space-y-3 rounded-xl border border-slate-300 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${item.tipo === 'bloqueio' ? 'bg-rose-200 text-rose-600' : 'bg-amber-200 text-amber-700'}`}>{item.tipo === 'bloqueio' ? 'Bloqueio' : 'Decisão'}</span>
                    <span className="text-xs text-slate-500">Registado em {new Date(item.created_at).toLocaleDateString('pt-PT')}</span>
                  </div>
                  <h3 className="font-semibold text-slate-900">{item.titulo}</h3>
                </div>
                {!isCollaborator ? (
                  <select value={item.estado} onChange={(e) => updateEstado(item, e.target.value)} className="rounded-lg border border-slate-400 bg-white px-2 py-1.5 text-xs font-medium">
                    {ESTADOS.map((estado) => <option key={estado} value={estado}>{estado}</option>)}
                  </select>
                ) : (
                  <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700">{item.estado}</span>
                )}
              </div>
              {item.descricao && <p className="whitespace-pre-wrap text-sm text-slate-700">{item.descricao}</p>}
              <div className="grid gap-2 text-xs sm:grid-cols-3">
                {item.impacto && <div><span className="font-semibold text-slate-500">Impacto</span><p className="mt-0.5 text-slate-700">{item.impacto}</p></div>}
                {item.responsavel && <div><span className="font-semibold text-slate-500">Responsável</span><p className="mt-0.5 text-slate-700">{item.responsavel}</p></div>}
                {item.data_limite && <div><span className="font-semibold text-slate-500">Data limite</span><p className="mt-0.5 text-slate-700">{new Date(`${item.data_limite}T00:00:00`).toLocaleDateString('pt-PT')}</p></div>}
              </div>
              {item.plano_recuperacao && <div className="rounded-lg bg-blue-100 p-3 text-sm text-blue-800"><span className="font-semibold">Próxima ação / Plano de recuperação:</span><p className="mt-1 whitespace-pre-wrap">{item.plano_recuperacao}</p></div>}
            </article>
          ))}
        </div>
      )}

      {fechados.length > 0 && (
        <details className="rounded-xl border border-slate-300 bg-white p-4">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700">Histórico ({fechados.length})</summary>
          <div className="mt-3 space-y-2">
            {fechados.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 py-2 text-sm">
                <span className="text-slate-700">{item.titulo}</span>
                <span className="text-xs text-slate-500">{item.estado}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
