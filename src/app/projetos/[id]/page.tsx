'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import ProjetoPlaneamento from '@/components/projetos/ProjetoPlaneamento';
import ProjetoBloqueiosDecisoes from '@/components/projetos/ProjetoBloqueiosDecisoes';
import {
  COM_QUEM_ESTA_OPCOES,
  ESTADOS_PROJETO,
  FASES_PADRAO,
  calcularDataEntregaFase,
} from '@/lib/projetos/constants';

export default function ProjetoDetalhePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [projeto, setProjeto] = useState<any>(null);
  const [prazos, setPrazos] = useState<any[]>([]);
  const [registos, setRegistos] = useState<any[]>([]);
  const [equipa, setEquipa] = useState<any[]>([]);
  const [tab, setTab] = useState<'bases' | 'planeamento' | 'registos' | 'bloqueios'>('bases');

  const [onlyOpen, setOnlyOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [savingBase, setSavingBase] = useState(false);
  const [isCollaborator, setIsCollaborator] = useState(false);
  const [canDeleteProject, setCanDeleteProject] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletingProject, setDeletingProject] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [form, setForm] = useState({
    levantado_por: 'EP',
    especialidade: '',
    data_registo: new Date().toISOString().split('T')[0],
    tipo_comunicacao: 'Email',
    assunto: '',
    atribuido_a: 'DO',
    responsavel_equipa: '',
    resolucao_observacoes: '',
  });

  useEffect(() => {
    if (id) {
      loadAll();
      const requestedTab = new URLSearchParams(window.location.search).get('tab');
      if (requestedTab === 'planeamento') setTab('planeamento');
    }
  }, [id]);

  async function loadAll() {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase.from('profiles').select('role, is_active').eq('id', user.id).maybeSingle();
      setIsCollaborator(profile?.role === 'collaborator');
      setCanDeleteProject(profile?.is_active === true && ['administrator', 'manager'].includes(profile?.role || ''));
    }
    const [{ data: p }, { data: pr }, { data: reg }, { data: eq }] =
      await Promise.all([
        supabase.from('projetos').select('*').eq('id', id).single(),
        supabase.from('projeto_prazos').select('*').eq('projeto_id', id).order('ordem'),
        supabase.from('projeto_registos').select('*').eq('projeto_id', id).order('data_registo', { ascending: false }),
        supabase.from('equipa').select('*').eq('ativo', true).order('nome'),
      ]);

    if (p) {
      setProjeto({
        ...p,
        com_quem_esta: Array.isArray(p.com_quem_esta) ? p.com_quem_esta : [],
      });
    }
    setPrazos(pr || []);
    setRegistos(reg || []);
    setEquipa(eq || []);
  }

  async function handleDeleteProject(e: React.FormEvent) {
    e.preventDefault();
    if (!projeto || deleteConfirmation.trim() !== projeto.codigo) return;

    setDeletingProject(true);
    setDeleteError('');
    try {
      const response = await fetch(`/api/projetos/${id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível eliminar o projeto.');
      if (result.auditLogged === false) {
        window.alert('O projeto foi eliminado, mas não foi possível registar a operação na auditoria. Contacta o Administrador.');
      }
      router.push('/projetos');
      router.refresh();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Não foi possível eliminar o projeto.');
      setDeletingProject(false);
    }
  }

  async function handleSaveIdentificacao(e: React.FormEvent) {
    e.preventDefault();
    setSavingBase(true);
    const projectPatch = isCollaborator
      ? {
          data_inicio: projeto.data_inicio || null,
          data_fim: projeto.data_fim || null,
          fase_atual: projeto.fase_atual,
          estado: projeto.estado,
        }
      : {
          designacao: projeto.designacao,
          coordenador: projeto.coordenador,
          morada: projeto.morada,
          num_processo: projeto.num_processo,
          data_inicio: projeto.data_inicio || null,
          data_fim: projeto.data_fim || null,
          fase_atual: projeto.fase_atual,
          estado: projeto.estado,
          com_quem_esta: projeto.com_quem_esta,
          requerente_nome: projeto.requerente_nome,
          requerente_sede: projeto.requerente_sede,
          requerente_nif: projeto.requerente_nif,
          requerente_responsavel: projeto.requerente_responsavel,
          requerente_telemovel: projeto.requerente_telemovel,
          requerente_email: projeto.requerente_email,
        };
    const { error: projectError } = await supabase.from('projetos').update(projectPatch).eq('id', id);
    if (projectError) {
      setSavingBase(false);
      alert(`Não foi possível guardar as alterações: ${projectError.message}`);
      return;
    }

    if (!isCollaborator && projeto.requerente_id) {
      await supabase
        .from('requerentes')
        .update({
          nome: projeto.requerente_nome,
          sede: projeto.requerente_sede,
          nif: projeto.requerente_nif || null,
          responsavel: projeto.requerente_responsavel,
          telemovel: projeto.requerente_telemovel,
          email: projeto.requerente_email,
        })
        .eq('id', projeto.requerente_id);
    }

    setSavingBase(false);
    alert('Bases 01 e 02 atualizadas.');
  }

  async function handleSaveAcompanhamentoProjeto(e: React.FormEvent) {
    e.preventDefault();
    setSavingBase(true);
    const { error } = await supabase.from('projetos').update({
      coordenador: projeto.coordenador || null,
      fase_atual: projeto.fase_atual,
      estado: projeto.estado,
      com_quem_esta: projeto.com_quem_esta || [],
    }).eq('id', id);
    setSavingBase(false);
    if (error) {
      alert(`Não foi possível guardar o acompanhamento: ${error.message}`);
      return;
    }
    alert('Acompanhamento do projeto atualizado.');
  }

  async function handleAddRegisto(e: React.FormEvent) {
    e.preventDefault();
    const registoPayload = isCollaborator
      ? {
          projeto_id: id,
          data_registo: form.data_registo || null,
          tipo_comunicacao: form.tipo_comunicacao,
          assunto: form.assunto,
          atribuido_a: form.atribuido_a,
          responsavel_equipa: form.responsavel_equipa,
          resolucao_observacoes: form.resolucao_observacoes,
        }
      : { ...form, projeto_id: id };
    const { error } = await supabase.from('projeto_registos').insert(registoPayload);
    if (!error) {
      setNewOpen(false);
      setForm({
            levantado_por: 'EP',
        especialidade: '',
        data_registo: new Date().toISOString().split('T')[0],
        tipo_comunicacao: 'Email',
        assunto: '',
        atribuido_a: 'DO',
        responsavel_equipa: '',
        resolucao_observacoes: '',
      });
      loadAll();
    }
  }

  async function updateRegistoResponsavel(regId: string, responsavel_equipa: string) {
    setRegistos((prev) => prev.map((r) => (r.id === regId ? { ...r, responsavel_equipa } : r)));
    await supabase.from('projeto_registos').update({ responsavel_equipa }).eq('id', regId);
  }

  async function toggleResolver(reg: any) {
    const novaData = reg.data_resolucao ? null : new Date().toISOString().split('T')[0];
    await supabase.from('projeto_registos').update({ data_resolucao: novaData }).eq('id', reg.id);
    loadAll();
  }

  if (!projeto) return <div className="p-6 text-slate-500">A carregar projeto...</div>;

  const registosVisiveis = onlyOpen ? registos.filter((r) => !r.data_resolucao) : registos;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/projetos" className="text-sm text-blue-500 hover:underline">
          ← Voltar aos Projetos
        </Link>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 text-sm font-bold rounded bg-slate-950 text-white">
                {projeto.codigo}
              </span>
              <h1 className="text-2xl font-bold text-slate-900">{projeto.designacao}</h1>
            </div>
            <p className="text-sm text-slate-600 mt-1">
              {projeto.requerente_nome} • Coordenador: <strong>{projeto.coordenador || 'Não definido'}</strong>
            </p>
          </div>
          {canDeleteProject && (
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmation('');
                setDeleteError('');
                setDeleteDialogOpen(true);
              }}
              className="shrink-0 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-100"
            >
              Eliminar projeto
            </button>
          )}
        </div>
      </div>

      {deleteDialogOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="presentation">
          <form onSubmit={handleDeleteProject} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="delete-project-title">
            <div>
              <h2 id="delete-project-title" className="text-lg font-bold text-slate-900">Eliminar projeto definitivamente?</h2>
              <p className="mt-2 text-sm text-slate-600">Esta ação é irreversível. Serão eliminados o projeto e os respetivos registos associados, incluindo fases, especialidades, tarefas, aprovações, comunicações, bloqueios e associações de utilizadores. O registo do Requerente / Dono de Obra será preservado.</p>
              <p className="mt-3 text-sm font-medium text-slate-800">Para confirmar, escreve o código <span className="font-bold">{projeto.codigo}</span>.</p>
            </div>
            <input
              autoFocus
              value={deleteConfirmation}
              onChange={(e) => setDeleteConfirmation(e.target.value)}
              placeholder="Código do projeto"
              className="w-full rounded-lg border border-slate-400 px-3 py-2 text-sm"
            />
            {deleteError && <p role="alert" className="rounded-lg bg-red-100 p-3 text-sm text-red-600">{deleteError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={deletingProject} onClick={() => setDeleteDialogOpen(false)} className="rounded-lg border border-slate-400 px-4 py-2 text-sm text-slate-700 disabled:opacity-50">Cancelar</button>
              <button type="submit" disabled={deletingProject || deleteConfirmation.trim() !== projeto.codigo} className="rounded-lg bg-red-800 px-4 py-2 text-sm font-semibold text-white hover:bg-red-900 disabled:cursor-not-allowed disabled:opacity-40">{deletingProject ? 'A eliminar...' : 'Eliminar definitivamente'}</button>
            </div>
          </form>
        </div>
      )}

      <div className="flex flex-wrap border-b border-slate-300 gap-6 text-sm font-medium">
        <button onClick={() => setTab('bases')} className={`pb-2.5 border-b-2 transition ${tab === 'bases' ? 'border-slate-950 text-slate-900' : 'border-transparent text-slate-500'}`}>Identificação</button>
        <button onClick={() => setTab('planeamento')} className={`pb-2.5 border-b-2 transition ${tab === 'planeamento' ? 'border-slate-950 text-slate-900' : 'border-transparent text-slate-500'}`}>Fases / Trabalhos / Aprovações</button>
        <button onClick={() => setTab('registos')} className={`pb-2.5 border-b-2 transition ${tab === 'registos' ? 'border-slate-950 text-slate-900' : 'border-transparent text-slate-500'}`}>Comunicações ({registos.length})</button>
        <button onClick={() => setTab('bloqueios')} className={`pb-2.5 border-b-2 transition ${tab === 'bloqueios' ? 'border-slate-950 text-slate-900' : 'border-transparent text-slate-500'}`}>Bloqueios & Decisões</button>
      </div>

      {tab === 'registos' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyOpen}
                onChange={(e) => setOnlyOpen(e.target.checked)}
                className="rounded border-slate-400"
              />
              <span>Mostrar apenas pendentes (sem data de resolução)</span>
            </label>

            <button
              onClick={() => setNewOpen((v) => !v)}
              className="px-3 py-1.5 text-sm font-medium rounded-lg bg-slate-950 text-white hover:bg-slate-900"
            >
              {newOpen ? 'Cancelar' : '+ Novo Registo / Comunicação'}
            </button>
          </div>

          {newOpen && (
            <form onSubmit={handleAddRegisto} className="p-4 rounded-xl border border-slate-300 bg-white shadow-sm space-y-3">
              <div className="grid grid-cols-6 gap-3">
                <input
                  type="date"
                  value={form.data_registo}
                  onChange={(e) => setForm({ ...form, data_registo: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-400"
                />
                <select
                  value={form.tipo_comunicacao}
                  onChange={(e) => setForm({ ...form, tipo_comunicacao: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-400 bg-white"
                >
                  <option value="Email">Email</option>
                  <option value="Telefone">Telefone</option>
                  <option value="Reunião">Reunião</option>
                  <option value="Nota">Nota Interna</option>
                </select>
                {!isCollaborator && <input
                  placeholder="De (ex: EP_RM)"
                  value={form.levantado_por}
                  onChange={(e) => setForm({ ...form, levantado_por: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-400"
                />}
                <input
                  placeholder="Para (ex: DO)"
                  value={form.atribuido_a}
                  onChange={(e) => setForm({ ...form, atribuido_a: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-400"
                />
                <select
                  value={form.responsavel_equipa}
                  onChange={(e) => setForm({ ...form, responsavel_equipa: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-400 bg-white"
                >
                  <option value="">Responsável Equipa...</option>
                  {equipa.map((m) => (
                    <option key={m.id} value={m.nome}>{m.nome}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Assunto"
                  value={form.assunto}
                  onChange={(e) => setForm({ ...form, assunto: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-400"
                />
                {!isCollaborator && <input
                  placeholder="Especialidade / Tema"
                  value={form.especialidade}
                  onChange={(e) => setForm({ ...form, especialidade: e.target.value })}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-400"
                />}
              </div>
              <textarea
                rows={4}
                placeholder="Corpo da comunicação / Observações..."
                value={form.resolucao_observacoes}
                onChange={(e) => setForm({ ...form, resolucao_observacoes: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-400"
              />
              <button type="submit" className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 text-white">
                Guardar Registo
              </button>
            </form>
          )}

          <div className="space-y-3">
            {registosVisiveis.map((r) => (
              <div key={r.id} className="p-4 rounded-xl border border-slate-300 bg-white shadow-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">{r.data_registo}</span>
                    {r.tipo_comunicacao && (
                      <span className="px-2 py-0.5 text-xs rounded bg-blue-100 text-blue-600">{r.tipo_comunicacao}</span>
                    )}
                    {r.especialidade && (
                      <span className="px-2 py-0.5 text-xs rounded bg-purple-100 text-purple-600">{r.especialidade}</span>
                    )}
                    {(r.levantado_por || r.atribuido_a) && (
                      <span className="text-xs text-slate-600 font-medium">
                        {r.levantado_por} → {r.atribuido_a}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={r.responsavel_equipa || ''}
                      onChange={(e) => updateRegistoResponsavel(r.id, e.target.value)}
                      className="px-2 py-1 text-xs rounded-md border border-slate-300 bg-slate-100 text-slate-700"
                    >
                      <option value="">Atribuir equipa...</option>
                      {equipa.map((m) => (
                        <option key={m.id} value={m.nome}>{m.nome}</option>
                      ))}
                    </select>

                    <button
                      onClick={() => toggleResolver(r)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-full border transition ${
                        r.data_resolucao
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-600'
                          : 'bg-amber-100 border-amber-300 text-amber-700 hover:bg-amber-200'
                      }`}
                    >
                      {r.data_resolucao ? `Resolvido (${r.data_resolucao})` : 'Pendente • Marcar resolvido'}
                    </button>
                  </div>
                </div>

                <div className="font-semibold text-slate-900">{r.assunto || '(Sem assunto)'}</div>

                {r.resolucao_observacoes && (
                  <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 bg-slate-100 p-3 rounded-lg border border-slate-200">
                    {r.resolucao_observacoes}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'bases' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveIdentificacao} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-300 bg-white space-y-3 text-sm">
                <h2 className="font-bold text-slate-900">Identificação do Projeto</h2>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Designação</label>
                  <input
                    value={projeto.designacao || ''}
                    disabled={isCollaborator}
                    onChange={(e) => setProjeto({ ...projeto, designacao: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Data assinatura contrato</label>
                    <input
                      type="date"
                      value={projeto.data_inicio || ''}
                      onChange={(e) => setProjeto({ ...projeto, data_inicio: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Morada do Projeto</label>
                  <input
                    value={projeto.morada || ''}
                    disabled={isCollaborator}
                    onChange={(e) => setProjeto({ ...projeto, morada: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-300 bg-white space-y-3 text-sm">
                <h2 className="font-bold text-slate-900">Identificação do Requerente / DO</h2>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Dono de Obra</label>
                  <input
                    value={projeto.requerente_nome || ''}
                    disabled={isCollaborator}
                    onChange={(e) => setProjeto({ ...projeto, requerente_nome: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Pessoa Responsável</label>
                    <input
                      value={projeto.requerente_responsavel || ''}
                    disabled={isCollaborator}
                      onChange={(e) => setProjeto({ ...projeto, requerente_responsavel: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">NIF</label>
                    <input
                      value={projeto.requerente_nif || ''}
                    disabled={isCollaborator}
                      onChange={(e) => setProjeto({ ...projeto, requerente_nif: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Telefone</label>
                    <input
                      value={projeto.requerente_telemovel || ''}
                    disabled={isCollaborator}
                      onChange={(e) => setProjeto({ ...projeto, requerente_telemovel: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Email</label>
                    <input
                      value={projeto.requerente_email || ''}
                    disabled={isCollaborator}
                      onChange={(e) => setProjeto({ ...projeto, requerente_email: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Morada / Sede</label>
                  <input
                    value={projeto.requerente_sede || ''}
                    disabled={isCollaborator}
                    onChange={(e) => setProjeto({ ...projeto, requerente_sede: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-400"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingBase}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-950 text-white hover:bg-slate-900"
            >
              {savingBase ? 'A guardar...' : isCollaborator ? 'Guardar alterações operacionais' : 'Guardar Identificação e Requerente'}
            </button>
          </form>

        </div>
      )}

      {tab === 'planeamento' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveAcompanhamentoProjeto} className="rounded-xl border border-slate-300 bg-white p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Acompanhamento</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-sm">
              <label className="text-xs text-slate-600">Coordenador
                <select value={projeto.coordenador || ''} disabled={isCollaborator} onChange={(e) => setProjeto({ ...projeto, coordenador: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-400 bg-white">
                  <option value="">Selecionar...</option>
                  {equipa.filter((m) => m.papel === 'coordenador').map((m) => <option key={m.id} value={m.nome}>{m.nome}</option>)}
                </select>
              </label>
              <label className="text-xs text-slate-600">Fase atual
                <select value={projeto.fase_atual || 'Levantamento'} onChange={(e) => setProjeto({ ...projeto, fase_atual: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-400 bg-white">
                  {FASES_PADRAO.map((f) => <option key={f.nome} value={f.nome}>{f.nome}</option>)}
                </select>
              </label>
              <label className="text-xs text-slate-600">Estado
                <select value={projeto.estado || 'Não iniciada'} onChange={(e) => setProjeto({ ...projeto, estado: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-400 bg-white">
                  {ESTADOS_PROJETO.map((est) => <option key={est} value={est}>{est}</option>)}
                </select>
              </label>
              <div className="text-xs text-slate-600">Com quem está
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {COM_QUEM_ESTA_OPCOES.map((op) => {
                    const ativo = (projeto.com_quem_esta || []).includes(op);
                    return <button key={op} type="button" disabled={isCollaborator} onClick={() => {
                      const atual = projeto.com_quem_esta || [];
                      const proximo = ativo ? atual.filter((x: string) => x !== op) : [...atual, op];
                      setProjeto({ ...projeto, com_quem_esta: proximo });
                    }} className={`px-2.5 py-1 text-xs font-medium rounded-lg border ${ativo ? 'bg-slate-950 text-white border-slate-950' : 'bg-white text-slate-600 border-slate-400'}`}>{op}</button>;
                  })}
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={savingBase} className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-950 text-white hover:bg-slate-900 disabled:opacity-50">{savingBase ? 'A guardar...' : 'Guardar'}</button>
            </div>
          </form>
          <ProjetoPlaneamento
          projetoId={id}
          projetoCodigo={projeto.codigo}
          projetoDesignacao={projeto.designacao}
          prazosIniciais={prazos}
          equipa={equipa}
          isCollaborator={isCollaborator}
        />
        </div>
      )}

      {tab === 'bloqueios' && (
        <ProjetoBloqueiosDecisoes
          projetoId={id}
          equipa={equipa}
          isCollaborator={isCollaborator}
        />
      )}

    </div>
  );
}