'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Contact = { id: string; nome: string; email: string; empresa: string | null; ativo: boolean };
type Task = {
  id: string; projeto_id: string; fase_id: string | null; especialidade_id: string | null; aprovacao_id: string | null;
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
  const phaseLabelColors: Record<string, string> = {
    levantamento: '#86E3CE',
    'estudo prévio': '#D0E6A5',
    anteprojeto: '#FFDD94',
    'projeto de execução': '#FA897B',
    'assistência técnica': '#CCABD8',
  };
  const phaseLabelStyle = (name: string) => {
    const normalized = name.trim().toLocaleLowerCase('pt-PT');
    const color = phaseLabelColors[normalized];
    return color ? { backgroundColor: color, color: '#24312E' } : undefined;
  };
  const trabalhosFase = trabalhos.filter((item) => item.fase_id === fase?.id);

  async function atualizarFase(id: string, patch: any) {
    const atual = prazos.find((p) => p.id === id);
    if (!atual) return;
    const merged = { ...atual, ...patch };
    setPrazos((prev) => prev.map((p) => p.id === id ? merged : p));
    const { error } = await supabase.from('projeto_prazos').update({
      fase: merged.fase, data_inicio: merged.data_inicio || null, data_fim: merged.data_fim || null,
      prazo_contrato_dias: merged.prazo_contrato_dias, prorrogacao_dias: merged.prorrogacao_dias || 0,
      tecnico_responsavel: merged.tecnico_responsavel || null, contacto_externo_id: merged.contacto_externo_id || null,
    }).eq('id', id);
    if (error) setErro(error.message);
  }

  async function editarNomeFase(id: string, nomeAtual: string) {
    const novoNome = window.prompt('Editar nome da fase', nomeAtual);
    if (novoNome === null || !novoNome.trim() || novoNome.trim() === nomeAtual) return;
    await atualizarFase(id, { fase: novoNome.trim() });
  }

  async function removerFase(id: string, nome: string) {
    if (!confirm(`Queres mesmo remover a fase "${nome}" e todos os trabalhos e tarefas associados? Esta ação não pode ser desfeita.`)) return;
    const { error: tasksError } = await supabase.from('projeto_tarefas').delete().eq('fase_id', id);
    if (tasksError) { setErro(tasksError.message); return; }
    const { error: worksError } = await supabase.from('projeto_especialidades').delete().eq('fase_id', id);
    if (worksError) { setErro(worksError.message); return; }
    const { error: phaseError } = await supabase.from('projeto_prazos').delete().eq('id', id);
    if (phaseError) { setErro(phaseError.message); return; }
    setPrazos((prev) => prev.filter((p) => p.id !== id));
    if (faseAtiva === id) setFaseAtiva(prazos.find((p) => p.id !== id)?.id ?? '');
    await carregar();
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

  async function adicionarAprovacao() {
    if (!novaAprovacao.trim()) return;
    const { error } = await supabase.from('projeto_aprovacoes').insert({
      projeto_id: projetoId, ordem: aprovacoes.length + 1,
      nome: novaAprovacao.trim(), aplicavel: true, estado: 'Pendente',
    });
    if (error) setErro(error.message); else { setNovaAprovacao(''); await carregar(); }
  }

  async function editarNomeLinha(tipo: 'trabalho' | 'aprovacao', id: string, nomeAtual: string) {
    const novoNome = window.prompt('Editar nome', nomeAtual);
    if (novoNome === null || !novoNome.trim() || novoNome.trim() === nomeAtual) return;
    await atualizarLinha(tipo, id, tipo === 'trabalho' ? { especialidade: novoNome.trim() } : { nome: novoNome.trim() });
  }

  async function removerLinha(tipo: 'trabalho' | 'aprovacao', id: string) {
    if (!confirm('Queres mesmo remover este item e as respetivas tarefas?')) return;
    const table = tipo === 'trabalho' ? 'projeto_especialidades' : 'projeto_aprovacoes';
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) setErro(error.message); else await carregar();
  }

  async function adicionarTarefa(tipo: 'trabalho' | 'aprovacao', parentId: string, faseId?: string) {
    const nome = (novasTarefas[parentId] || '').trim();
    if (!nome) return;
    if (tipo === 'trabalho' && !faseId && !fase) return;
    const payload = {
      projeto_id: projetoId, fase_id: tipo === 'trabalho' ? (faseId || fase?.id || null) : null,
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


  const responsavelOptions = [
    ...equipa.map((m) => ({ value: `int:${m.nome}`, label: `${m.nome} · Arcos`, disabled: false })),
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
    ];
    return children.length ? Math.round(children.reduce((sum, value) => sum + value, 0) / children.length) : 0;
  };
  const formatDate = (value: string | null | undefined) =>
    value ? new Date(`${value}T00:00:00`).toLocaleDateString('pt-PT') : 'Por definir';
  const prazoDecorrido = (dataInicio: string | null | undefined, dataFim: string | null | undefined) => {
    if (!dataInicio) return '';
    const [anoInicio, mesInicio, diaInicio] = dataInicio.split('-').map(Number);
    const inicioUtc = Date.UTC(anoInicio, mesInicio - 1, diaInicio);
    if (dataFim) {
      const [anoFim, mesFim, diaFim] = dataFim.split('-').map(Number);
      const fimUtc = Date.UTC(anoFim, mesFim - 1, diaFim);
      return String(Math.floor((fimUtc - inicioUtc) / 86400000));
    }
    const hoje = new Date();
    const hojeUtc = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    const dias = Math.floor((hojeUtc - inicioUtc) / 86400000);
    return dias > 0 ? String(dias) : '';
  };
  const deadlineMeta = (date: string | null | undefined, progress: number) => {
    if (progress >= 100) return { label: 'Concluído', className: 'text-emerald-700 bg-emerald-50' };
    if (!date) return { label: 'Sem data fim', className: 'text-slate-500 bg-slate-100' };
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const due = new Date(`${date}T00:00:00`);
    return due < today
      ? { label: 'Atrasado', className: 'text-red-700 bg-red-50' }
      : { label: 'No prazo', className: 'text-emerald-700 bg-emerald-50' };
  };
  const deadlineMetaFase = (phase: any) => {
    let dataPrevista: string | null = null;
    if (phase.data_inicio && phase.prazo_contrato_dias != null) {
      const [ano, mes, dia] = phase.data_inicio.split('-').map(Number);
      const prevista = new Date(Date.UTC(ano, mes - 1, dia));
      prevista.setUTCDate(prevista.getUTCDate() + Number(phase.prazo_contrato_dias) + Number(phase.prorrogacao_dias || 0));
      dataPrevista = prevista.toISOString().slice(0, 10);
    }
    const comparar = (phase.data_fim || new Date().toISOString().slice(0, 10));
    const atrasada = dataPrevista ? comparar > dataPrevista : false;
    if (phase.data_fim) {
      return { label: 'Entregue', className: 'text-emerald-800 bg-emerald-100' };
    }
    return atrasada
      ? { label: 'Atraso', className: 'text-red-800 bg-red-100' }
      : { label: 'No prazo', className: 'text-yellow-800 bg-yellow-100' };
  };
  const renderPhaseSummaryMeta = (phase: any, progress: number) => {
    const meta = deadlineMetaFase(phase);
    return (
      <span className="flex flex-wrap items-center justify-end gap-1.5 text-[11px]">
        <span className="text-slate-500">Fim: {formatDate(phase.data_fim)}</span>
        <span className={`rounded-full px-2 py-0.5 font-semibold ${meta.className}`}>{meta.label}</span>
        <span className="font-semibold tabular-nums text-slate-700">{progress}%</span>
        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} /></span>
      </span>
    );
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
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="font-bold text-sm">Fases</h3>
        {prazos.map((p) => {
          const phaseWorks = trabalhos.filter((x) => x.fase_id === p.id);
          const phaseTaskCount = tarefas.filter((t) => t.fase_id === p.id).length;
          const phaseProgress = progressForPhase(p.id);
          return (
            <details key={p.id} className="rounded-lg border border-slate-200 overflow-hidden" style={{ backgroundColor: phaseLabelStyle(p.fase)?.backgroundColor ? `color-mix(in srgb, ${phaseLabelStyle(p.fase)!.backgroundColor} 18%, white)` : '#FFFFFF' }} onToggle={(e) => { if (e.currentTarget.open) setFaseAtiva(p.id); }}>
              <summary className="cursor-pointer list-none px-4 py-3 flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: phaseLabelStyle(p.fase)?.backgroundColor ?? '#F8FAFC', color: '#24312E' }}>
                <span className="flex items-center gap-2 font-semibold text-sm"><span className="text-slate-600">▸</span><span className="px-1 py-0.5">{p.fase}</span>{!isCollaborator && <><button type="button" className="text-xs font-medium text-blue-700 hover:underline" title="Editar fase" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void editarNomeFase(p.id, p.fase); }}>Editar</button><button type="button" className="text-xs font-medium text-red-600 hover:underline" title="Remover fase" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void removerFase(p.id, p.fase); }}>Remover</button></>}</span>
                <span className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">{phaseWorks.length} trabalhos · {phaseTaskCount} tarefas</span>{renderPhaseSummaryMeta(p, phaseProgress)}</span>
              </summary>
              <div className="p-3 md:p-4 space-y-3 border-t border-slate-200" style={{ backgroundColor: phaseLabelStyle(p.fase)?.backgroundColor ? `color-mix(in srgb, ${phaseLabelStyle(p.fase)!.backgroundColor} 18%, white)` : '#FFFFFF' }}>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 rounded-lg bg-slate-50 p-3">
                  <label className="text-xs">Responsável
                    <select className={inputClass} value={responsavelValue(p.tecnico_responsavel, p.contacto_externo_id)} disabled={isCollaborator}
                      onChange={(e) => atualizarFase(p.id, responsavelPatch(e.target.value, 'tecnico_responsavel'))}>
                      <option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
                    </select>
                  </label>
                  <label className="text-xs">Prazo contratual (dias)<input className={inputClass} type="number" disabled={isCollaborator} value={p.prazo_contrato_dias ?? ''} onChange={(e) => atualizarFase(p.id, { prazo_contrato_dias: e.target.value === '' ? null : Number(e.target.value) })}/></label>
                  <label className="text-xs">Prorrogação (dias)<input className={inputClass} type="number" disabled={isCollaborator} value={p.prorrogacao_dias ?? 0} onChange={(e) => atualizarFase(p.id, { prorrogacao_dias: Number(e.target.value) || 0 })}/></label>
                  <label className="text-xs">Data de início<input className={inputClass} type="date" value={p.data_inicio || ''} onChange={(e) => atualizarFase(p.id, { data_inicio: e.target.value || null })}/></label>
                  <label className="text-xs">Data de fim / entrega<input className={inputClass} type="date" value={p.data_fim || ''} onChange={(e) => atualizarFase(p.id, { data_fim: e.target.value || null })}/></label>
                  <label className="text-xs">Prazo Decorrido (dias)<input className={inputClass + ' bg-slate-100 text-slate-600 cursor-not-allowed'} type="text" value={prazoDecorrido(p.data_inicio, p.data_fim)} readOnly aria-readonly="true" tabIndex={-1}/></label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-sm">Trabalhos Envolvidos</h4>
                    {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Novo trabalho / especialidade" value={faseAtiva === p.id ? novoTrabalho : ''} onFocus={() => setFaseAtiva(p.id)} onChange={(e) => setNovoTrabalho(e.target.value)}/><button className={buttonClass + ' bg-slate-900 text-white'} onClick={() => { setFaseAtiva(p.id); void adicionarTrabalho(p.id); }}>Adicionar</button></div>}
                  </div>
                  {phaseWorks.map((item) => (
                    <details key={item.id} className="ml-5 md:ml-10 overflow-hidden rounded-xl border border-l-[6px] shadow-sm" style={{ borderColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 48%, white)`, borderLeftColor: phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8', backgroundColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 10%, white)` }}>
                      <summary className="cursor-pointer list-none px-4 py-3 flex flex-wrap justify-between gap-2 border-b" style={{ backgroundColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 24%, white)`, borderColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 42%, white)` }}>
                        <span className="flex items-center gap-2 text-sm font-bold text-slate-900"><span style={{ color: phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#64748B' }}>▸</span>{item.especialidade}{!isCollaborator && <><button type="button" className="text-xs text-blue-700 hover:underline" title="Editar nome" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void editarNomeLinha('trabalho', item.id, item.especialidade); }}>Editar</button><button type="button" className="text-xs text-red-600 hover:underline" title="Remover trabalho" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void removerLinha('trabalho', item.id); }}>Remover</button></>}</span>
                        <span className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">{item.estado || 'Pendente'} · {tarefas.filter((t) => t.especialidade_id === item.id).length} tarefas</span>{renderSummaryMeta(item.data_fim, progressForItem(item.id, 'especialidade_id', item.estado))}</span>
                      </summary>
                      <div className="p-3 md:p-4 space-y-3" style={{ backgroundColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 10%, white)` }}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <label className="text-xs">Estado<select className={inputClass} value={item.estado || 'Pendente'} onChange={(e) => atualizarLinha('trabalho', item.id, { estado: e.target.value })}><option>Pendente</option><option>Em curso</option><option>Entregue</option></select></label>
                          <label className="text-xs">Responsável<select className={inputClass} value={responsavelValue(item.tecnico_responsavel, item.contacto_externo_id)} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, responsavelPatch(e.target.value, 'tecnico_responsavel'))}><option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
                          <label className="text-xs">Data início<input className={inputClass} type="date" value={item.data_inicio || ''} onChange={(e) => atualizarLinha('trabalho', item.id, { data_inicio: e.target.value || null })}/></label>
                          <label className="text-xs">Data fim<input className={inputClass} type="date" value={item.data_fim || ''} onChange={(e) => atualizarLinha('trabalho', item.id, { data_fim: e.target.value || null })}/></label>
                        </div>
                        <details open className="group ml-4 md:ml-8 border-l-[3px] pl-4 md:pl-6 py-1 space-y-3" style={{ borderColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 62%, white)` }}>
                          <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2" style={{ backgroundColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 28%, white)` }}>
                            <span className="flex items-center gap-2">
                              <span className="inline-block transition-transform group-open:rotate-90">▸</span>
                              <span className="rounded-md px-1 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-800">Tarefas</span>
                              <span className="text-[11px] text-slate-600">Nível 3</span>
                            </span>
                            {!isCollaborator && <div className="flex min-w-0 flex-1 justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                              <input className={inputClass + ' min-w-0 max-w-xs'} placeholder="Nova tarefa" value={novasTarefas[item.id] || ''} onChange={(e) => setNovasTarefas((prev) => ({ ...prev, [item.id]: e.target.value }))}/>
                              <button type="button" className={buttonClass + ' shrink-0 text-slate-900'} style={{ backgroundColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 42%, white)` }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); void adicionarTarefa('trabalho', item.id, p.id); }}>Adicionar tarefa</button>
                            </div>}
                          </summary>
                          <div className="space-y-3 pt-1">
                            {tarefas.filter((t) => t.especialidade_id === item.id).map((t) => (
                              <div key={t.id} className="ml-2 md:ml-4 rounded-lg border border-l-4 bg-white/90 p-3 shadow-sm space-y-2" style={{ borderColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 42%, white)`, borderLeftColor: `color-mix(in srgb, ${phaseLabelColors[p.fase.trim().toLocaleLowerCase('pt-PT')] ?? '#94A3B8'} 72%, white)` }}>
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                                  <label className="text-xs md:col-span-5">Nome<input className={inputClass} value={t.nome} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { nome: e.target.value })}/></label>
                                  <label className="text-xs md:col-span-2">Estado<select className={inputClass} value={t.estado} onChange={(e) => atualizarTarefa(t.id, { estado: e.target.value })}>{taskStates.map((v) => <option key={v}>{v}</option>)}</select></label>
                                  <label className="text-xs md:col-span-2">Início<input className={inputClass} type="date" value={t.data_inicio || ''} onChange={(e) => atualizarTarefa(t.id, { data_inicio: e.target.value || null })}/></label>
                                  <label className="text-xs md:col-span-2">Fim<input className={inputClass} type="date" value={t.data_fim || ''} onChange={(e) => atualizarTarefa(t.id, { data_fim: e.target.value || null })}/></label>
                                  {!isCollaborator && <div className="md:col-span-1 flex justify-end"><button className="text-red-600 text-xs whitespace-nowrap" onClick={() => removerTarefa(t.id)}>Apagar</button></div>}
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                  <label className="text-xs">Responsável
                                    <select className={inputClass} value={responsavelValue(t.responsavel_equipa, t.contacto_externo_id)} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, responsavelPatch(e.target.value, "responsavel_equipa") as Partial<Task>)}>
                                      <option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
                                    </select>
                                  </label>
                                </div>
                              </div>
                            ))}
                          </div>
                        </details>
                      </div>
                    </details>
                  ))}
                </div>


              </div>
            </details>
          );
        })}

      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="font-bold text-sm">Aprovações</h3>
        <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-sm">Aprovações</h4>
                    {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Nova aprovação / entidade" value={novaAprovacao} onChange={(e) => setNovaAprovacao(e.target.value)}/><button className={buttonClass + ' bg-slate-900 text-white'} onClick={() => void adicionarAprovacao()}>Adicionar</button></div>}
                  </div>
                  {aprovacoes.map((item) => (
                    <details key={item.id} className="border-l-4 border-amber-300 rounded-r-lg border-y border-r border-slate-200 bg-white">
                      <summary className="cursor-pointer list-none px-3 py-2.5 flex flex-wrap justify-between gap-2 bg-white hover:bg-slate-50">
                        <span className="flex items-center gap-2 text-sm font-medium">▸ {item.nome}{!isCollaborator && <><button type="button" className="text-xs text-blue-700 hover:underline" title="Editar nome" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void editarNomeLinha('aprovacao', item.id, item.nome); }}>Editar</button><button type="button" className="text-xs text-red-600 hover:underline" title="Remover aprovação" onClick={(e) => { e.preventDefault(); e.stopPropagation(); void removerLinha('aprovacao', item.id); }}>Remover</button></>}</span>
                        <span className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">{item.estado || 'Pendente'} · {tarefas.filter((t) => t.aprovacao_id === item.id).length} tarefas</span>{renderSummaryMeta(item.data_aprovacao, progressForItem(item.id, 'aprovacao_id', item.estado))}</span>
                      </summary>
                      <div className="p-3 space-y-3 bg-slate-50/60">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <label className="text-xs">Estado<select className={inputClass} value={item.estado || 'Pendente'} onChange={(e) => atualizarLinha('aprovacao', item.id, { estado: e.target.value })}><option>Pendente</option><option>Submetido</option><option>Aprovado</option></select></label>
                          <label className="text-xs">Responsável<select className={inputClass} value={responsavelValue(item.tecnico_responsavel, item.contacto_externo_id)} disabled={isCollaborator} onChange={(e) => atualizarLinha('aprovacao', item.id, responsavelPatch(e.target.value, 'tecnico_responsavel'))}><option value="">Sem responsável</option>{responsavelOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
                          <label className="text-xs">Data submissão<input className={inputClass} type="date" value={item.data_submissao || ''} onChange={(e) => atualizarLinha('aprovacao', item.id, { data_submissao: e.target.value || null })}/></label>
                          <label className="text-xs">Data aprovação<input className={inputClass} type="date" value={item.data_aprovacao || ''} onChange={(e) => atualizarLinha('aprovacao', item.id, { data_aprovacao: e.target.value || null })}/></label>
                        </div>
                        <div className="ml-4 md:ml-8 border-l-2 border-slate-200 pl-3 md:pl-5 space-y-2">
                          <div className="font-semibold text-xs">Tarefas</div>
                          {tarefas.filter((t) => t.aprovacao_id === item.id).map((t) => (
                            <div key={t.id} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm space-y-2">
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                                <label className="text-xs md:col-span-5">Nome<input className={inputClass} value={t.nome} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { nome: e.target.value })}/></label>
                                <label className="text-xs md:col-span-2">Estado<select className={inputClass} value={t.estado} onChange={(e) => atualizarTarefa(t.id, { estado: e.target.value })}>{taskStates.map((v) => <option key={v}>{v}</option>)}</select></label>
                                <label className="text-xs md:col-span-2">Início<input className={inputClass} type="date" value={t.data_inicio || ''} onChange={(e) => atualizarTarefa(t.id, { data_inicio: e.target.value || null })}/></label>
                                <label className="text-xs md:col-span-2">Fim<input className={inputClass} type="date" value={t.data_fim || ''} onChange={(e) => atualizarTarefa(t.id, { data_fim: e.target.value || null })}/></label>
                                {!isCollaborator && <div className="md:col-span-1 flex justify-end"><button className="text-red-600 text-xs whitespace-nowrap" onClick={() => removerTarefa(t.id)}>Apagar</button></div>}
                              </div>
                              <div className="flex justify-end">{renderSummaryMeta(t.data_fim, isCompleteState(t.estado) ? 100 : 0)}</div>
                            </div>
                          ))}
                          {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Nova tarefa" value={novasTarefas[item.id] || ''} onChange={(e) => setNovasTarefas((prev) => ({ ...prev, [item.id]: e.target.value }))}/><button className={buttonClass + ' bg-blue-600 text-white'} onClick={() => adicionarTarefa('aprovacao', item.id)}>Adicionar tarefa</button></div>}
                        </div>
                      </div>
                    </details>
                  ))}
                </div>
        </div>
      </section>

    </div>
  );
}
