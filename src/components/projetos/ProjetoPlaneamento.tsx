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
  const [novoContacto, setNovoContacto] = useState({ nome: '', email: '', empresa: '' });
  const [novoTrabalho, setNovoTrabalho] = useState('');
  const [novaAprovacao, setNovaAprovacao] = useState('');
  const [novasTarefas, setNovasTarefas] = useState<Record<string, string>>({});
  const [emailContactoId, setEmailContactoId] = useState('');
  const [mensagemEmail, setMensagemEmail] = useState('');
  const [aEnviar, setAEnviar] = useState(false);
  const [aGuardarContacto, setAGuardarContacto] = useState(false);
  const [erro, setErro] = useState('');

  async function carregar() {
    const [{ data: esp }, { data: aprov }, { data: tasks }, { data: contacts }, { data: phases }] = await Promise.all([
      supabase.from('projeto_especialidades').select('*').eq('projeto_id', projetoId).order('ordem'),
      supabase.from('projeto_aprovacoes').select('*').eq('projeto_id', projetoId).order('ordem'),
      supabase.from('projeto_tarefas').select('*').eq('projeto_id', projetoId).order('ordem'),
      supabase.from('projeto_contactos_externos').select('*').eq('ativo', true).order('nome'),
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

  async function adicionarTrabalho() {
    if (!novoTrabalho.trim() || !fase) return;
    const { error } = await supabase.from('projeto_especialidades').insert({
      projeto_id: projetoId, fase_id: fase.id, ordem: trabalhosFase.length + 1,
      especialidade: novoTrabalho.trim(), aplicavel: true, estado: 'Pendente',
      fases_aplicaveis: [fase.fase],
    });
    if (error) setErro(error.message); else { setNovoTrabalho(''); await carregar(); }
  }

  async function adicionarAprovacao() {
    if (!novaAprovacao.trim() || !fase) return;
    const { error } = await supabase.from('projeto_aprovacoes').insert({
      projeto_id: projetoId, fase_id: fase.id, ordem: aprovacoesFase.length + 1,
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

  async function adicionarTarefa(tipo: 'trabalho' | 'aprovacao', parentId: string) {
    const nome = (novasTarefas[parentId] || '').trim();
    if (!nome || !fase) return;
    const payload = {
      projeto_id: projetoId, fase_id: fase.id,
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

  async function adicionarContacto(e: React.FormEvent) {
    e.preventDefault();
    setAGuardarContacto(true); setErro('');
    const { error } = await supabase.from('projeto_contactos_externos').insert({
      nome: novoContacto.nome.trim(), email: novoContacto.email.trim().toLowerCase(),
      empresa: novoContacto.empresa.trim() || null,
    });
    if (error) setErro(error.code === '23505' ? 'Já existe um contacto com este email.' : error.message);
    else { setNovoContacto({ nome: '', email: '', empresa: '' }); await carregar(); }
    setAGuardarContacto(false);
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

  return (
    <div className="space-y-5">
      {erro && <div className="rounded-lg bg-red-50 text-red-700 px-3 py-2 text-sm">{erro}</div>}
      <div className="flex flex-wrap gap-2">
        {prazos.map((p) => <button key={p.id} onClick={() => setFaseAtiva(p.id)}
          className={`${fase?.id === p.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200'} px-3 py-2 rounded-lg text-sm font-medium`}>
          {p.fase}
        </button>)}
      </div>

      <ProjetoFasesGantt prazos={prazos} />
      {fase && <section className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm">03 • Fases do Projeto & Prazos Contratuais (Dias Corridos)</div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          <label>Responsável interno
            <select className={inputClass} value={fase.tecnico_responsavel || ''} disabled={isCollaborator} onChange={(e) => atualizarFase(fase.id, { tecnico_responsavel: e.target.value || null, contacto_externo_id: null })}>
              <option value="">Selecionar equipa...</option>{equipa.map((m) => <option key={m.id} value={m.nome}>{m.nome}</option>)}
            </select>
          </label>
          <label>Responsável externo
            <select className={inputClass} value={fase.contacto_externo_id || ''} disabled={isCollaborator} onChange={(e) => atualizarFase(fase.id, { contacto_externo_id: e.target.value || null, tecnico_responsavel: null })}>
              <option value="">Nenhum</option>{contactos.map((c) => <option key={c.id} value={c.id}>{c.nome} · {c.empresa || c.email}</option>)}
            </select>
          </label>
          <label>Prazo contratual (dias)
            <input className={inputClass} type="number" disabled={isCollaborator} value={fase.prazo_contrato_dias ?? ''} onChange={(e) => atualizarFase(fase.id, { prazo_contrato_dias: e.target.value === '' ? null : Number(e.target.value) })}/>
          </label>
          <label>Prorrogação (dias)<input className={inputClass} type="number" value={fase.prorrogacao_dias ?? 0} onChange={(e) => atualizarFase(fase.id, { prorrogacao_dias: Number(e.target.value) || 0 })}/></label>
          <label>Data de início<input className={inputClass} type="date" value={fase.data_inicio || ''} onChange={(e) => atualizarFase(fase.id, { data_inicio: e.target.value || null })}/></label>
          <label>Data de fim / entrega<input className={inputClass} type="date" value={fase.data_fim || ''} onChange={(e) => atualizarFase(fase.id, { data_fim: e.target.value || null })}/></label>
        </div>
      </section>}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="font-bold text-sm">04 • Trabalhos Envolvidos ({trabalhosFase.length})</div>
          {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Novo trabalho / especialidade" value={novoTrabalho} onChange={(e) => setNovoTrabalho(e.target.value)}/><button className={buttonClass + ' bg-slate-900 text-white'} onClick={adicionarTrabalho}>Adicionar</button></div>}
          {trabalhosFase.map((item) => <div key={item.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
            <div className="flex justify-between gap-2"><input className={inputClass + ' font-semibold'} value={item.especialidade} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, { especialidade: e.target.value })}/>{!isCollaborator && <button className="text-red-600 text-xs" onClick={() => removerLinha('trabalho', item.id)}>Remover</button>}</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs">Estado<select className={inputClass} value={item.estado || 'Pendente'} onChange={(e) => atualizarLinha('trabalho', item.id, { estado: e.target.value })}><option>Pendente</option><option>Em curso</option><option>Entregue</option></select></label>
              <label className="text-xs">Técnico que elaborou<input className={inputClass} value={item.tecnico_elaborou || ''} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, { tecnico_elaborou: e.target.value })}/></label>
              <label className="text-xs">Data início<input className={inputClass} type="date" value={item.data_inicio || ''} onChange={(e) => atualizarLinha('trabalho', item.id, { data_inicio: e.target.value || null })}/></label>
              <label className="text-xs">Data fim<input className={inputClass} type="date" value={item.data_fim || ''} onChange={(e) => atualizarLinha('trabalho', item.id, { data_fim: e.target.value || null })}/></label>
              <label className="text-xs">Responsável interno<select className={inputClass} value={item.tecnico_responsavel || ''} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, { tecnico_responsavel: e.target.value || null, contacto_externo_id: null })}><option value="">Selecionar...</option>{equipa.map((m) => <option key={m.id} value={m.nome}>{m.nome}</option>)}</select></label>
              <label className="text-xs">Responsável externo<select className={inputClass} value={item.contacto_externo_id || ''} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, { contacto_externo_id: e.target.value || null, tecnico_responsavel: null })}><option value="">Nenhum</option>{contactos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
              <label className="text-xs col-span-2">Notas<input className={inputClass} value={item.notas || ''} onChange={(e) => atualizarLinha('trabalho', item.id, { notas: e.target.value })}/></label>
              <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={!!item.aplicavel} disabled={isCollaborator} onChange={(e) => atualizarLinha('trabalho', item.id, { aplicavel: e.target.checked })}/> Aplicável nesta fase</label>
            </div>
            <div className="border-t border-slate-100 pt-2 space-y-2">
              <div className="font-semibold text-xs">Tarefas</div>
              {tarefas.filter((t) => t.especialidade_id === item.id).map((t) => <div key={t.id} className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end bg-slate-50 p-2 rounded">
                <label className="text-xs md:col-span-2">Nome<input className={inputClass} value={t.nome} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { nome: e.target.value })}/></label>
                <label className="text-xs">Estado<select className={inputClass} value={t.estado} onChange={(e) => atualizarTarefa(t.id, { estado: e.target.value })}>{taskStates.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label className="text-xs">Responsável<select className={inputClass} value={t.responsavel_equipa || ''} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { responsavel_equipa: e.target.value || null, contacto_externo_id: null })}><option value="">Equipa...</option>{equipa.map((m) => <option key={m.id} value={m.nome}>{m.nome}</option>)}</select></label>
                <label className="text-xs">Externo<select className={inputClass} value={t.contacto_externo_id || ''} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { contacto_externo_id: e.target.value || null, responsavel_equipa: null })}><option value="">Nenhum</option>{contactos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
                <button className="text-red-600 text-xs" onClick={() => removerTarefa(t.id)}>Apagar</button>
                <label className="text-xs">Início<input className={inputClass} type="date" value={t.data_inicio || ''} onChange={(e) => atualizarTarefa(t.id, { data_inicio: e.target.value || null })}/></label>
                <label className="text-xs">Fim<input className={inputClass} type="date" value={t.data_fim || ''} onChange={(e) => atualizarTarefa(t.id, { data_fim: e.target.value || null })}/></label>
              </div>)}
              {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Nova tarefa" value={novasTarefas[item.id] || ''} onChange={(e) => setNovasTarefas((prev) => ({ ...prev, [item.id]: e.target.value }))}/><button className={buttonClass + ' bg-blue-600 text-white'} onClick={() => adicionarTarefa('trabalho', item.id)}>Adicionar tarefa</button></div>}
            </div>
          </div>)}
        </section>

        <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="font-bold text-sm">05 • Aprovações & Entidades Externas ({aprovacoesFase.length})</div>
          {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Nova aprovação / entidade" value={novaAprovacao} onChange={(e) => setNovaAprovacao(e.target.value)}/><button className={buttonClass + ' bg-slate-900 text-white'} onClick={adicionarAprovacao}>Adicionar</button></div>}
          {aprovacoesFase.map((item) => <div key={item.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
            <div className="flex justify-between gap-2"><input className={inputClass + ' font-semibold'} value={item.nome} disabled={isCollaborator} onChange={(e) => atualizarLinha('aprovacao', item.id, { nome: e.target.value })}/>{!isCollaborator && <button className="text-red-600 text-xs" onClick={() => removerLinha('aprovacao', item.id)}>Remover</button>}</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs">Estado<select className={inputClass} value={item.estado || 'Pendente'} onChange={(e) => atualizarLinha('aprovacao', item.id, { estado: e.target.value })}><option>Pendente</option><option>Submetido</option><option>Aprovado</option></select></label>
              <label className="text-xs">Responsável interno<select className={inputClass} value={item.tecnico_responsavel || ''} disabled={isCollaborator} onChange={(e) => atualizarLinha('aprovacao', item.id, { tecnico_responsavel: e.target.value || null, contacto_externo_id: null })}><option value="">Selecionar...</option>{equipa.map((m) => <option key={m.id} value={m.nome}>{m.nome}</option>)}</select></label>
              <label className="text-xs">Responsável externo<select className={inputClass} value={item.contacto_externo_id || ''} disabled={isCollaborator} onChange={(e) => atualizarLinha('aprovacao', item.id, { contacto_externo_id: e.target.value || null, tecnico_responsavel: null })}><option value="">Nenhum</option>{contactos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
              <label className="text-xs">Data submissão<input className={inputClass} type="date" value={item.data_submissao || ''} onChange={(e) => atualizarLinha('aprovacao', item.id, { data_submissao: e.target.value || null })}/></label>
              <label className="text-xs">Data aprovação<input className={inputClass} type="date" value={item.data_aprovacao || ''} onChange={(e) => atualizarLinha('aprovacao', item.id, { data_aprovacao: e.target.value || null })}/></label>
              <label className="text-xs col-span-2">Notas<input className={inputClass} value={item.notas || ''} onChange={(e) => atualizarLinha('aprovacao', item.id, { notas: e.target.value })}/></label>
              <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={!!item.aplicavel} disabled={isCollaborator} onChange={(e) => atualizarLinha('aprovacao', item.id, { aplicavel: e.target.checked })}/> Necessário nesta fase</label>
            </div>
            <div className="border-t border-slate-100 pt-2 space-y-2">
              <div className="font-semibold text-xs">Tarefas</div>
              {tarefas.filter((t) => t.aprovacao_id === item.id).map((t) => <div key={t.id} className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end bg-slate-50 p-2 rounded">
                <label className="text-xs md:col-span-2">Nome<input className={inputClass} value={t.nome} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { nome: e.target.value })}/></label>
                <label className="text-xs">Estado<select className={inputClass} value={t.estado} onChange={(e) => atualizarTarefa(t.id, { estado: e.target.value })}>{taskStates.map((s) => <option key={s}>{s}</option>)}</select></label>
                <label className="text-xs">Responsável<select className={inputClass} value={t.responsavel_equipa || ''} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { responsavel_equipa: e.target.value || null, contacto_externo_id: null })}><option value="">Equipa...</option>{equipa.map((m) => <option key={m.id} value={m.nome}>{m.nome}</option>)}</select></label>
                <label className="text-xs">Externo<select className={inputClass} value={t.contacto_externo_id || ''} disabled={isCollaborator} onChange={(e) => atualizarTarefa(t.id, { contacto_externo_id: e.target.value || null, responsavel_equipa: null })}><option value="">Nenhum</option>{contactos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
                <button className="text-red-600 text-xs" onClick={() => removerTarefa(t.id)}>Apagar</button>
                <label className="text-xs">Início<input className={inputClass} type="date" value={t.data_inicio || ''} onChange={(e) => atualizarTarefa(t.id, { data_inicio: e.target.value || null })}/></label>
                <label className="text-xs">Fim<input className={inputClass} type="date" value={t.data_fim || ''} onChange={(e) => atualizarTarefa(t.id, { data_fim: e.target.value || null })}/></label>
              </div>)}
              {!isCollaborator && <div className="flex gap-2"><input className={inputClass} placeholder="Nova tarefa" value={novasTarefas[item.id] || ''} onChange={(e) => setNovasTarefas((prev) => ({ ...prev, [item.id]: e.target.value }))}/><button className={buttonClass + ' bg-blue-600 text-white'} onClick={() => adicionarTarefa('aprovacao', item.id)}>Adicionar tarefa</button></div>}
            </div>
          </div>)}
        </section>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="font-bold text-sm">Contactos externos</div>
        {!isCollaborator && <form onSubmit={adicionarContacto} className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input required className={inputClass} placeholder="Nome" value={novoContacto.nome} onChange={(e) => setNovoContacto({ ...novoContacto, nome: e.target.value })}/>
          <input required type="email" className={inputClass} placeholder="Email" value={novoContacto.email} onChange={(e) => setNovoContacto({ ...novoContacto, email: e.target.value })}/>
          <input className={inputClass} placeholder="Empresa (opcional)" value={novoContacto.empresa} onChange={(e) => setNovoContacto({ ...novoContacto, empresa: e.target.value })}/>
          <button disabled={aGuardarContacto} className={buttonClass + ' bg-slate-900 text-white'}>Adicionar contacto</button>
        </form>}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {contactos.map((c) => <div key={c.id} className="border border-slate-200 rounded-lg p-3 text-xs"><strong>{c.nome}</strong><div>{c.email}</div><div className="text-slate-500">{c.empresa || ''}</div></div>)}
        </div>
      </section>

      {!isCollaborator && (
        <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="font-bold text-sm">Email individual a contacto externo</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-sm">Contacto<select className={inputClass} value={emailContactoId} onChange={(e) => setEmailContactoId(e.target.value)}><option value="">Selecionar contacto...</option>{contactos.map((c) => <option key={c.id} value={c.id}>{c.nome} · {c.email}</option>)}</select></label>
            <label className="text-sm">Mensagem adicional<textarea className={inputClass} rows={3} value={mensagemEmail} onChange={(e) => setMensagemEmail(e.target.value)} placeholder="Escreve uma mensagem opcional para acompanhar o resumo automático."/></label>
          </div>
          {emailContactoId && (tarefasContacto.length ? resumoTarefasHtmlPreview() : <p className="text-xs text-amber-700">Este contacto não tem tarefas atribuídas neste projeto.</p>)}
          <button disabled={!emailContactoId || tarefasContacto.length === 0 || aEnviar} onClick={enviarEmail} className={buttonClass + ' bg-blue-600 text-white disabled:opacity-50'}>{aEnviar ? 'A enviar...' : 'Enviar email com resumo'}</button>
        </section>
      )}
    </div>
  );
}
