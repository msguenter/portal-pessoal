'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import ProjetoFasesGantt from '@/components/projetos/ProjetoFasesGantt';
import { calcularDataEntregaFase } from '@/lib/projetos/constants';

type Contact = { id: string; nome: string; email: string; empresa: string | null; ativo: boolean };
type Task = {
  id: string; projeto_id: string; fase_id: string; especialidade_id: string | null; aprovacao_id: string | null;
  nome: string; estado: string; responsavel_equipa: string | null; contacto_externo_id: string | null;
  data_inicio: string | null; data_fim: string | null; ordem: number;
};

const inputClass = 'w-full min-w-0 px-2 py-1.5 text-xs rounded border border-slate-300 bg-white';
const buttonClass = 'px-3 py-1.5 text-xs rounded-lg font-medium';
const taskStates = ['Pendente', 'Em curso', 'Concluída', 'Bloqueada'];

export default function ProjetoPlaneamento({
  projetoId, projetoCodigo, projetoDesignacao, prazosIniciais, equipa, isCollaborator,
}: {
  projetoId: string; projetoCodigo: string; projetoDesignacao: string; prazosIniciais: any[];
  equipa: any[]; isCollaborator: boolean;
}) {
  const [prazos, setPrazos] = useState<any[]>(prazosIniciais);
  const [trabalhos, setTrabalhos] = useState<any[]>([]);
  const [aprovacoes, setAprovacoes] = useState<any[]>([]);
  const [tarefas, setTarefas] = useState<Task[]>([]);
  const [contactos, setContactos] = useState<Contact[]>([]);
  const [faseAtiva, setFaseAtiva] = useState(prazosIniciais[0]?.id ?? '');
  const [novoTrabalho, setNovoTrabalho] = useState('');
  const [novaAprovacao, setNovaAprovacao] = useState('');
  const [novasTarefas, setNovasTarefas] = useState<Record<string, string>>({});
  const [emailContactoId, setEmailContactoId] = useState('');
  const [mensagemEmail, setMensagemEmail] = useState('');
  const [aEnviar, setAEnviar] = useState(false);
  const [erro, setErro] = useState('');

  async function carregar() {
    const [{ data: esp }, { data: aprov }, { data: tasks }, { data: contacts }, { data: phases }] = await Promise.all([
      supabase.from('projeto_especialidades').select('*').eq('projeto_id', projetoId).order('ordem'),
      supabase.from('projeto_aprovacoes').select('*').eq('projeto_id', projetoId).order('ordem'),
      supabase.from('projeto_tarefas').select('*').eq('projeto_id', projetoId).order('ordem'),
      supabase.from('projeto_contactos_externos').select('*').order('nome'),
      supabase.from('projeto_prazos').select('*').eq('projeto_id', projetoId).order('ordem'),
    ]);
    setTrabalhos(esp ?? []);
    setAprovacoes(aprov ?? []);
    setTarefas((tasks ?? []) as Task[]);
    setContactos((contacts ?? []) as Contact[]);
    if (phases) setPrazos(phases);
    if (!faseAtiva && phases?.[0]) setFaseAtiva(phases[0].id);
  }

  useEffect(() => { void carregar(); }, [projetoId]);

  const fase = prazos.find((p) => p.id === faseAtiva) ?? prazos[0];
  const trabalhosFase = trabalhos.filter((item) => item.fase_id === fase?.id);
  const aprovacoesFase = aprovacoes.filter((item) => item.fase_id === fase?.id);
  const tarefasContacto = useMemo(() => tarefas.filter((t) => t.contacto_externo_id === emailContactoId), [tarefas, emailContactoId]);
  const contactoEmail = contactos.find((c) => c.id === emailContactoId);

  async function atualizarFase(id: string, patch: any) {
    const atual = prazos.find((p) => p.id === id);
    if (!atual) return;
    const merged = { ...atual, ...patch };
    if ('data_inicio' in patch || 'prazo_contrato_dias' in patch || 'prorrogacao_dias' in patch) {
      merged.data_fim = calcularDataEntregaFase(merged.data_inicio, null, merged.prazo_contrato_dias, merged.prorrogacao_dias);
    }
    setPrazos((prev) => prev.map((p) => p.id === id ? merged : p));
    const { error } = await supabase.from('projeto_prazos').update({
      data_inicio: merged.data_inicio || null, data_fim: merged.data_fim || null,
      prazo_contrato_dias: merged.prazo_contrato_dias, prorrogacao_dias: merged.prorrogacao_dias || 0,
      tecnico_responsavel: merged.tecnico_responsavel || null, contacto_externo_id: merged.contacto_externo_id || null,
    }).eq('id', id);
    if (error) setErro(error.message);
  }

  async function atualizarLinha(tipo: 'trabalho' | 'aprovacao', id: string, patch: any) {
    const table = tipo === 'trabalho' ? 'projeto_especialidades' : 'projeto_aprovacoes';
    const setter = tipo === 'trabalho' ? setTrabalhos : setAprovacoes;
    setter((prev: any[]) => prev.map((item) => item.id === id ? { ...item, ...patch } : item));
    const { error } = await supabase.from(table).update(patch).eq('id', id);
    if (error) setErro(error.message);
  }

  async function adicionarTrabalho(faseId?: string) {
    const faseDestino = prazos.find((p) => p.id === (faseId || fase?.id));
    if (!novoTrabalho.trim() || !faseDestino) return;
    const { error } = await supabase.from('projeto_especialidades').insert({
      projeto_id: projetoId, fase_id: faseDestino.id, ordem: trabalhos.filter((x) => x.fase_id === faseDestino.id).length + 1,
      especialidade: novoTrabalho.trim(), aplicavel: true, estado: 'Pendente',
      fases_aplicaveis: [faseDestino.fase],
    });
    if (error) setErro(error.message); else { setNovoTrabalho(''); await carregar(); }
  }

  async function adicionarAprovacao(faseId?: string) {
    const faseDestino = prazos.find((p) => p.id === (faseId || fase?.id));
    if (!novaAprovacao.trim() || !faseDestino) return;
    const { error } = await supabase.from('projeto_aprovacoes').insert({
      projeto_id: projetoId, fase_id: faseDestino.id, ordem: aprovacoes.filter((x) => x.fase_id === faseDestino.id).length + 1,
      nome: novaAprovacao.trim(), aplicavel: true, estado: 'Pendente',
    });
    if (error) setErro(error.message); else { setNovaAprovacao(''); await carregar(); }
  }

  async function removerLinha(tipo: 'trabalho' | 'aprovacao', id: string) {
    if (!confirm('Queres mesmo remover este item e as respetivas tarefas?')) return;
    const table = tipo === 'trabalho' ? 'projeto_especialidades' : 'projeto_aprovacoes';
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) setErro(error.message); else await carregar();
  }

  async function adicionarTarefa(tipo: 'trabalho' | 'aprovacao', parentId: string, faseId?: string) {
    const nome = (novasTarefas[parentId] || '').trim();
    if (!nome || !fase) return;
    const payload = {
      projeto_id: projetoId, fase_id: faseId || fase.id,
      especialidade_id: tipo === 'trabalho' ? parentId : null,
      aprovacao_id: tipo === 'aprovacao' ? parentId : null,
      nome, estado: 'Pendente', ordem: tarefas.filter((t) => t.especialidade_id === parentId || t.aprovacao_id === parentId).length + 1,
    };
    const { error } = await supabase.from('projeto_tarefas').insert(payload);
    if (error) setErro(error.message); else {
      setNovasTarefas((prev) => ({ ...prev, [parentId]: '' }));
      await carregar();
    }
  }

  async function atualizarTarefa(id: string, patch: Partial<Task>) {
    setTarefas((prev) => prev.map((t) => t.id === id ? { ...t, ...patch } : t));
    const { error } = await supabase.from('projeto_tarefas').update(patch).eq('id', id);
    if (error) setErro(error.message);
  }

  async function removerTarefa(id: string) {
    const { error } = await supabase.from('projeto_tarefas').delete().eq('id', id);
    if (error) setErro(error.message); else await carregar();
  }


  async function enviarEmail() {
    if (!emailContactoId || !contactoEmail) return;
    setAEnviar(true); setErro('');
    try {
      const response = await fetch('/api/projetos/email-contacto', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projetoId, contactoId: emailContactoId, mensagem: mensagemEmail }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível enviar o email.');
      alert('Email enviado com sucesso.');
      setMensagemEmail('');
    } catch (error: any) { setErro(error.message || 'Falha no envio.'); }
    finally { setAEnviar(false); }
  }

  function resumoTarefasHtmlPreview() {
    if (!contactoEmail) return null;
    return (
      <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-2">
        <p><strong>Assunto:</strong> Projeto {projetoCodigo} · {projetoDesignacao} • Tarefas atribuídas – {contactoEmail.nome}</p>
        <p className="font-semibold">Resumo automático das tarefas ({tarefasContacto.length})</p>
        {tarefasContacto.map((task) => {
          const trabalho = trabalhos.find((x) => x.id === task.especialidade_id);
          const aprov = aprovacoes.find((x) => x.id === task.aprovacao_id);
          return <div key={task.id} className="border-t border-slate-200 pt-2">
            <strong>{prazos.find((p) => p.id === task.fase_id)?.fase || 'Fase'} · {trabalho?.especialidade || aprov?.nome || 'Item do projeto'}</strong> — {task.nome}
            <div>Estado: {task.estado} • Início: {task.data_inicio || 'Por definir'} • Fim: {task.data_fim || 'Por definir'}</div>
          </div>;
        })}
        {mensagemEmail && <p className="whitespace-pre-wrap border-t border-slate-200 pt-2"><strong>Mensagem adicional:</strong> {mensagemEmail}</p>}
      </div>
    );
  }

  const responsavelOptions = [
    ...equipa.map((m) => ({ value: `int:${m.nome}`, label: `${m.nome} · Equipa` })),
    ...contactos.map((c) => ({ value: `ext:${c.id}`, label: `${c.nome} · ${c.empresa || c.email}${c.ativo ? ' · Externo' : ' · Inativo'}`, disabled: !c.ativo })),
  ];
  const responsavelValue = (interno: string | null, externo: string | null) =>
    externo ? `ext:${externo}` : interno ? `int:${interno}` : '';
  const responsavelPatch = (value: string, internoField: string) => ({
    [internoField]: value.startsWith('int:') ? value.slice(4) : null,
    contacto_externo_id: value.startsWith('ext:') ? value.slice(4) : null,
  });
  const isCompleteState = (state: string | null | undefined) =>
    ['concluída', 'concluida', 'concluído', 'concluido', 'entregue', 'aprovado'].includes((state || '').trim().toLowerCase());
  const progressForItem = (itemId: string, taskField: 'especialidade_id' | 'aprovacao_id', state: string | null | undefined) => {
    const children = tarefas.filter((t) => t[taskField] === itemId);
    if (!children.length) return isCompleteState(state) ? 100 : 0;
    return Math.round(children.filter((t) => isCompleteState(t.estado)).length / children.length * 100);
  };
  const progressForPhase = (phaseId: string) => {
    const children = [
      ...trabalhos.filter((x) => x.fase_id === phaseId).map((x) => progressForItem(x.id, 'especialidade_id', x.estado)),
      ...aprovacoes.filter((x) => x.fase_id === phaseId).map((x) => progressForItem(x.id, 'aprovacao_id', x.estado)),
    ];
    return children.length ? Math.round(children.reduce((sum, value) => sum + value, 0) / children.length) : 0;
  };
  const formatDate = (value: string | null | undefined) =>
    value ? new Date(`${value}T00:00:00`).toLocaleDateString('pt-PT') : 'Por definir';
  const deadlineMeta = (date: string | null | undefined, progress: number) => {
    if (progress >= 100) return { label: 'Concluído', className: 'text-emerald-700 bg-emerald-50' };
    if (!date) return { label: 'Sem data fim', className: 'text-slate-500 bg-slate-100' };
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const due = new Date(`${date}T00:00:00`);
    return due < today
      ? { label: 'Atrasado', className: 'text-red-700 bg-red-50' }
      : { label: 'No prazo', className: 'text-emerald-700 bg-emerald-50' };
  };
  const renderSummaryMeta = (date: string | null | undefined, progress: number) => {
    const meta = deadlineMeta(date, progress);
    return (
      <span className="flex flex-wrap items-center justify-end gap-1.5 text-[11px]">
        <span className="text-slate-500">Fim: {formatDate(date)}</span>
        <span className={`rounded-full px-2 py-0.5 font-semibold ${meta.className}`}>{meta.label}</span>
        <span className="font-semibold tabular-nums text-slate-700">{progress}%</span>
        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} /></span>
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {erro && <div className="rounded-lg bg-red-50 text-red-700 px-3 py-2 text-sm">{erro}</div>}
      <ProjetoFasesGantt prazos={prazos} />
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div>
          <h3 className="font-bold text-sm">Planeamento do projeto</h3>
          <p className="text-xs text-slate-500 mt-1">Expande cada fase, depois um trabalho ou aprovação, para consultar e gerir as respetivas tarefas.</p>
        </div>
        {prazos.map((p) => {
          const phaseWorks = trabalhos.filter((x) => x.fase_id === p.id);
          const phaseApprovals = aprovacoes.filter((x) => x.fase_id === p.id);
          const phaseTaskCount = tarefas.filter((t) => t.fase_id === p.id).length;
          const phaseProgress = progressForPhase(p.id);
          return (
            <details key={p.id} className="rounded-lg border border-slate-200 overflow-hidden" onToggle={(e) => { if (e.currentTarget.open) setFaseAtiva(p.id); }}>
              <summary className="cursor-pointer list-none bg-slate-50 hover:bg-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-sm"><span className="text-slate-400 mr-2">▸</span>{p.fase}</span>
                <span className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">{phaseWorks.length} trabalhos · {phaseApprovals.length} aprovações · {phaseTaskCount} tarefas</span>{renderSummaryMeta(p.data_fim, phaseProgress)}</span>
              </summary>
              <div className="p-3 md:p-4 space-y-3 border-t border-slate-200">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3">
                  <label className="text-xs">Responsável
                    <select className={inputClass} value={responsavelValue(p.tecnico_responsavel, p.contacto_externo_id)} disabled={isCollaborator}
                      onChange={(e) => atualizarFase(p.id, responsavelPatch(e.target.value, 'tecnico_responsavel'))}>
                      <option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value} disabled={'disabled' in o && o.disabled}>{o.label}</option>)}
                    </select>
                  </label>
                  <label className="text-xs">Prazo contratual (dias)<input className={inputClass} type="number" disabled={isCollaborator} value={p.prazo_contrato_dias ?? ''} onChange={(e) => atualizarFase(p.id, { prazo_contrato_dias: e.target.value === '' ? null : Number(e.target.value) })}/></label>
                  <label className="text-xs">Prorrogação (dias)<input className={inputClass} type="number" disabled={isCollaborator} value={p.prorrogacao_dias ?? 0} onChange={(e) => atualizarFase(p.id, { prorrogacao_dias: Number(e.target.value) || 0 })}/></label>
                  <label className="text-xs">Data de início<input className={inputClass} type="date" value={p.data_inicio || ''} onChange={(e) => atualizarFase(p.id, { data_inicio: e.target.value || null })}/></label>
                  <label className="text-xs">Data de fim / entrega<input className={inputClass} type="date" value={p.data_fim || ''} onChange={(e) => atualizarFase(p.id, { data_fim: e.target.value || null })}/></label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-sm">Trabalhos Envolvidos</h4>
                    {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Novo trabalho / especialidade" value={faseAtiva === p.id ? novoTrabalho : ''} onFocus={() => setFaseAtiva(p.id)} onChange={(e) => setNovoTrabalho(e.target.value)}/><button className={buttonClass + ' bg-slate-900 text-white'} onClick={() => { setFaseAtiva(p.id); void adicionarTrabalho(p.id); }}>Adicionar</button></div>}
                  </div>
                  {phaseWorks.map((item) => (
                    <details key={item.id} className="ml-2 md:ml-4 border-l-2 border-blue-200 rounded-r-lg border-y border-r border-slate-200">
                      <summary className="cursor-pointer list-none px-3 py-2.5 flex flex-wrap justify-between gap-2 bg-white hover:bg-slate-50">
                        <span className="text-sm font-medium">▸ {item.especialidade}</span>
                        <span className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">{item.estado || 'Pendente'} · {tarefas.filter((t) => t.especialidade_id === item.id).length} tarefas</span>{renderSummaryMeta(item.data_fim, progressForItem(item.id, 'especialidade_id', item.estado))}</span>
                      </summary>
                      <div className="p-3 space-y-3 bg-slate-50/60">
                        <div className="flex justify-between gap-2"><input className={inputClass + ' font-semibold'} value={item.especialidade} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, { especialidade: e.target.value })}/>{!isCollaborator && <button className="text-red-600 text-xs" onClick={() => removerLinha('trabalho', item.id)}>Remover</button>}</div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <label className="text-xs">Estado<select className={inputClass} value={item.estado || 'Pendente'} onChange={(e) => atualizarLinha('trabalho', item.id, { estado: e.target.value })}><option>Pendente</option><option>Em curso</option><option>Entregue</option></select></label>
                          <label className="text-xs">Técnico que elaborou<input className={inputClass} value={item.tecnico_elaborou || ''} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, { tecnico_elaborou: e.target.value })}/></label>
                          <label className="text-xs">Responsável<select className={inputClass} value={responsavelValue(item.tecnico_responsavel, item.contacto_externo_id)} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, responsavelPatch(e.target.value, 'tecnico_responsavel'))}><option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
                          <label className="text-xs">Data início<input className={inputClass} type="date" value={item.data_inicio || ''} onChange={(e) => atualizarLinha('trabalho', item.id, { data_inicio: e.target.value || null })}/></label>
                          <label className="text-xs">Data fim<input className={inputClass} type="date" value={item.data_fim || ''} onChange={(e) => atualizarLinha('trabalho', item.id, { data_fim: e.target.value || null })}/></label>
                          <label className="text-xs">Notas<input className={inputClass} value={item.notas || ''} onChange={(e) => atualizarLinha('trabalho', item.id, { notas: e.target.value })}/></label>
                          <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={!!item.aplicavel} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, { aplicavel: e.target.checked })}/> Aplicável nesta fase</label>
                        </div>
                        <div className="space-y-2">
                          <div className="font-semibold text-xs">Tarefas</div>
                          {tarefas.filter((t) => t.especialidade_id === item.id).map((t) => (
                            <div key={t.id} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end bg-white border border-slate-200 p-2 rounded">
                              <label className="text-xs md:col-span-2">Nome<input className={inputClass} value={t.nome} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { nome: e.target.value })}/><span className="mt-1 block">{renderSummaryMeta(t.data_fim, isCompleteState(t.estado) ? 100 : 0)}</span></label>
                              <label className="text-xs">Estado<select className={inputClass} value={t.estado} onChange={(e) => atualizarTarefa(t.id, { estado: e.target.value })}>{taskStates.map((v) => <option key={v}>{v}</option>)}</select></label>
                              <label className="text-xs">Responsável<select className={inputClass} value={responsavelValue(t.responsavel_equipa, t.contacto_externo_id)} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, responsavelPatch(e.target.value, 'responsavel_equipa') as Partial<Task>)}><option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
                              {!isCollaborator && <button className="text-red-600 text-xs" onClick={() => removerTarefa(t.id)}>Apagar tarefa</button>}
                              <label className="text-xs">Início<input className={inputClass} type="date" value={t.data_inicio || ''} onChange={(e) => atualizarTarefa(t.id, { data_inicio: e.target.value || null })}/></label>
                              <label className="text-xs">Fim<input className={inputClass} type="date" value={t.data_fim || ''} onChange={(e) => atualizarTarefa(t.id, { data_fim: e.target.value || null })}/></label>
                            </div>
                          ))}
                          {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Nova tarefa" value={novasTarefas[item.id] || ''} onChange={(e) => setNovasTarefas((prev) => ({ ...prev, [item.id]: e.target.value }))}/><button className={buttonClass + ' bg-blue-600 text-white'} onClick={() => adicionarTarefa('trabalho', item.id, p.id)}>Adicionar tarefa</button></div>}
                        </div>
                      </div>
                    </details>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-sm">Aprovações & Entidades Externas</h4>
                    {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Nova aprovação / entidade" value={faseAtiva === p.id ? novaAprovacao : ''} onFocus={() => setFaseAtiva(p.id)} onChange={(e) => setNovaAprovacao(e.target.value)}/><button className={buttonClass + ' bg-slate-900 text-white'} onClick={() => { setFaseAtiva(p.id); void adicionarAprovacao(p.id); }}>Adicionar</button></div>}
                  </div>
                  {phaseApprovals.map((item) => (
                    <details key={item.id} className="ml-2 md:ml-4 border-l-2 border-amber-200 rounded-r-lg border-y border-r border-slate-200">
                      <summary className="cursor-pointer list-none px-3 py-2.5 flex flex-wrap justify-between gap-2 bg-white hover:bg-slate-50">
                        <span className="text-sm font-medium">▸ {item.nome}</span>
                        <span className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">{item.estado || 'Pendente'} · {tarefas.filter((t) => t.aprovacao_id === item.id).length} tarefas</span>{renderSummaryMeta(item.data_aprovacao, progressForItem(item.id, 'aprovacao_id', item.estado))}</span>
                      </summary>
                      <div className="p-3 space-y-3 bg-slate-50/60">
                        <div className="flex justify-between gap-2"><input className={inputClass + ' font-semibold'} value={item.nome} disabled={isCollaborator} onChange={(e) => atualizarLinha('aprovacao', item.id, { nome: e.target.value })}/>{!isCollaborator && <button className="text-red-600 text-xs" onClick={() => removerLinha('aprovacao', item.id)}>Remover</button>}</div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <label className="text-xs">Estado<select className={inputClass} value={item.estado || 'Pendente'} onChange={(e) => atualizarLinha('aprovacao', item.id, { estado: e.target.value })}><option>Pendente</option><option>Submetido</option><option>Aprovado</option></select></label>
                          <label className="text-xs">Responsável<select className={inputClass} value={responsavelValue(item.tecnico_responsavel, item.contacto_externo_id)} disabled={isCollaborator} onChange={(e) => atualizarLinha('aprovacao', item.id, responsavelPatch(e.target.value, 'tecnico_responsavel'))}><option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
                          <label className="text-xs">Data submissão<input className={inputClass} type="date" value={item.data_submissao || ''} onChange={(e) => atualizarLinha('aprovacao', item.id, { data_submissao: e.target.value || null })}/></label>
                          <label className="text-xs">Data aprovação<input className={inputClass} type="date" value={item.data_aprovacao || ''} onChange={(e) => atualizarLinha('aprovacao', item.id, { data_aprovacao: e.target.value || null })}/></label>
                          <label className="text-xs">Notas<input className={inputClass} value={item.notas || ''} onChange={(e) => atualizarLinha('aprovacao', item.id, { notas: e.target.value })}/></label>
                          <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={!!item.aplicavel} disabled={isCollaborator} onChange={(e) => atualizarLinha('aprovacao', item.id, { aplicavel: e.target.checked })}/> Necessário nesta fase</label>
                        </div>
                        <div className="space-y-2">
                          <div className="font-semibold text-xs">Tarefas</div>
                          {tarefas.filter((t) => t.aprovacao_id === item.id).map((t) => (
                            <div key={t.id} className="grid grid-cols-1 md:grid-cols-5 gap-2 items-end bg-white border border-slate-200 p-2 rounded">
                              <label className="text-xs md:col-span-2">Nome<input className={inputClass} value={t.nome} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { nome: e.target.value })}/></label>
                              <label className="text-xs">Estado<select className={inputClass} value={t.estado} onChange={(e) => atualizarTarefa(t.id, { estado: e.target.value })}>{taskStates.map((v) => <option key={v}>{v}</option>)}</select></label>
                              <label className="text-xs">Responsável<select className={inputClass} value={responsavelValue(t.responsavel_equipa, t.contacto_externo_id)} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, responsavelPatch(e.target.value, 'responsavel_equipa') as Partial<Task>)}><option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
                              {!isCollaborator && <button className="text-red-600 text-xs" onClick={() => removerTarefa(t.id)}>Apagar tarefa</button>}
                              <label className="text-xs">Início<input className={inputClass} type="date" value={t.data_inicio || ''} onChange={(e) => atualizarTarefa(t.id, { data_inicio: e.target.value || null })}/></label>
                              <label className="text-xs">Fim<input className={inputClass} type="date" value={t.data_fim || ''} onChange={(e) => atualizarTarefa(t.id, { data_fim: e.target.value || null })}/></label>
                            </div>
                          ))}
                          {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Nova tarefa" value={novasTarefas[item.id] || ''} onChange={(e) => setNovasTarefas((prev) => ({ ...prev, [item.id]: e.target.value }))}/><button className={buttonClass + ' bg-blue-600 text-white'} onClick={() => adicionarTarefa('aprovacao', item.id, p.id)}>Adicionar tarefa</button></div>}
                        </div>
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            </details>
          );
        })}
      </section>

      {!isCollaborator && <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="font-bold text-sm">Email individual a contacto externo</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm">Contacto<select className={inputClass} value={emailContactoId} onChange={(e) => setEmailContactoId(e.target.value)}><option value="">Selecionar contacto...</option>{contactos.filter((c) => c.ativo).map((c) => <option key={c.id} value={c.id}>{c.nome} · {c.email}</option>)}</select></label>
          <label className="text-sm">Mensagem adicional<textarea className={inputClass} rows={3} value={mensagemEmail} onChange={(e) => setMensagemEmail(e.target.value)} placeholder="Escreve uma mensagem opcional para acompanhar o resumo automático."/></label>
        </div>
        {emailContactoId && (tarefasContacto.length ? resumoTarefasHtmlPreview() : <p className="text-xs text-amber-700">Este contacto não tem tarefas atribuídas neste projeto.</p>)}
        <button disabled={!emailContactoId || tarefasContacto.length === 0 || aEnviar} onClick={enviarEmail} className={buttonClass + ' bg-blue-600 text-white disabled:opacity-50'}>{aEnviar ? 'A enviar...' : 'Enviar email com resumo'}</button>
      </section>}
    </div>
  );
}
