'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

type AttentionItem = {
  id: string;
  projetoId: string;
  codigo: string;
  designacao: string;
  titulo: string;
  detalhe: string;
  data: string | null;
  prioridade: 'critica' | 'atencao' | 'normal';
  tipo: string;
};

function isDone(value: unknown) {
  return ['concluida', 'concluída', 'concluído', 'concluido', 'entregue', 'aprovado', 'resolvido'].includes(
    String(value ?? '').trim().toLowerCase(),
  );
}

function dateDistance(value: string | null) {
  if (!value) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${value}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

function formatDate(value: string | null) {
  if (!value) return 'Sem prazo definido';
  return new Date(`${value}T00:00:00`).toLocaleDateString('pt-PT');
}

export default function ProjetosAttentionPanel({ projetos }: { projetos: any[] }) {
  const [role, setRole] = useState<string | null>(null);
  const [responsavelAtual, setResponsavelAtual] = useState('');
  const [loadingIdentity, setLoadingIdentity] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadIdentity() {
      const [{ data: userData }, { data: profileData }] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('profiles').select('display_name, role').maybeSingle(),
      ]);
      const email = userData.user?.email?.trim().toLowerCase() || '';
      const displayName = String(profileData?.display_name || '').trim();

      let teamName = '';
      if (email) {
        const { data: member } = await supabase
          .from('equipa')
          .select('nome')
          .ilike('email', email)
          .maybeSingle();
        teamName = String(member?.nome || '').trim();
      }

      if (active) {
        setRole(profileData?.role || null);
        setResponsavelAtual(teamName || displayName);
        setLoadingIdentity(false);
      }
    }
    loadIdentity();
    return () => { active = false; };
  }, []);

  const items = useMemo(() => {
    const isCollaborator = role === 'collaborator';
    const currentName = responsavelAtual.trim().toLowerCase();
    const result: AttentionItem[] = [];

    for (const project of projetos) {
      if (project.estado === 'Concluído') continue;
      const phaseDeadline = project.entrega_fase_atual || null;
      const phaseDays = dateDistance(phaseDeadline);
      if (!isCollaborator && project.estado === 'Aguarda resposta DO') {
        result.push({
          id: `decision-${project.id}`,
          projetoId: project.id,
          codigo: project.codigo,
          designacao: project.designacao,
          titulo: 'Resposta / decisão do Dono de Obra pendente',
          detalhe: `Fase atual: ${project.fase_atual}`,
          data: phaseDeadline,
          prioridade: phaseDays !== null && phaseDays < 0 ? 'critica' : 'atencao',
          tipo: 'Decisão',
        });
      }

      if (!isCollaborator && phaseDays !== null && phaseDays < 0) {
        result.push({
          id: `phase-${project.id}`,
          projetoId: project.id,
          codigo: project.codigo,
          designacao: project.designacao,
          titulo: `Prazo da fase atual ultrapassado`,
          detalhe: `${project.fase_atual} · ${Math.abs(phaseDays)} dia(s) de atraso`,
          data: phaseDeadline,
          prioridade: 'critica',
          tipo: 'Prazo',
        });
      } else if (!isCollaborator && phaseDays !== null && phaseDays <= 7 && phaseDays >= 0) {
        result.push({
          id: `phase-soon-${project.id}`,
          projetoId: project.id,
          codigo: project.codigo,
          designacao: project.designacao,
          titulo: 'Prazo da fase atual próximo',
          detalhe: `${project.fase_atual} · ${phaseDays} dia(s) restante(s)`,
          data: phaseDeadline,
          prioridade: 'atencao',
          tipo: 'Prazo',
        });
      }

      for (const blocker of project.projeto_bloqueios_decisoes || []) {
        if (['Resolvido', 'Cancelado'].includes(blocker.estado)) continue;
        const days = dateDistance(blocker.data_limite || null);
        result.push({
          id: `blocker-${blocker.id}`,
          projetoId: project.id,
          codigo: project.codigo,
          designacao: project.designacao,
          titulo: `${blocker.tipo === 'decisao' ? 'Decisão pendente' : 'Bloqueio'}: ${blocker.titulo}`,
          detalhe: `${blocker.responsavel ? `Responsável: ${blocker.responsavel}` : 'Sem responsável'} · ${blocker.estado}`,
          data: blocker.data_limite || null,
          prioridade: days !== null && days < 0 ? 'critica' : 'atencao',
          tipo: blocker.tipo === 'decisao' ? 'Decisão' : 'Bloqueio',
        });
      }

      for (const task of project.projeto_tarefas || []) {
        if (isDone(task.estado)) continue;
        const parent = task.especialidade_id
          ? (project.projeto_especialidades || []).find((item: any) => item.id === task.especialidade_id)
          : (project.projeto_aprovacoes || []).find((item: any) => item.id === task.aprovacao_id);
        const assigned = parent?.contacto_externo_id ? '' : String(parent?.tecnico_responsavel || '').trim().toLowerCase();
        if (isCollaborator && (!currentName || assigned !== currentName)) continue;
        const days = dateDistance(task.data_fim || null);
        if (days === null || days > 7) continue;
        if (isCollaborator && !assigned) continue;

        const phase = task.fase_id ? (project.projeto_prazos || []).find((p: any) => p.id === task.fase_id) : null;
        const taskScope = task.aprovacao_id ? `Aprovação · ${parent?.nome || 'Projeto'}` : (phase?.fase || project.fase_atual);
        result.push({
          id: `task-${task.id}`,
          projetoId: project.id,
          codigo: project.codigo,
          designacao: project.designacao,
          titulo: task.nome,
          detalhe: `Tarefa · ${taskScope} · ${task.estado || 'Pendente'}`,
          data: task.data_fim || null,
          prioridade: days !== null && days < 0 ? 'critica' : days !== null ? 'atencao' : 'normal',
          tipo: 'Tarefa',
        });
      }

      if (!isCollaborator) {
        for (const approval of project.projeto_aprovacoes || []) {
          if (!approval.aplicavel || isDone(approval.estado)) continue;
          result.push({
            id: `approval-${approval.id}`,
            projetoId: project.id,
            codigo: project.codigo,
            designacao: project.designacao,
            titulo: `Aprovação pendente: ${approval.nome}`,
            detalhe: `Projeto · Estado: ${approval.estado || 'Pendente'}`,
            data: approval.data_submissao || null,
            prioridade: 'atencao',
            tipo: 'Aprovação',
          });
        }
      }

      for (const communication of project.projeto_registos || []) {
        if (communication.data_resolucao) continue;
        const assigned = String(communication.responsavel_equipa || '').trim().toLowerCase();
        if (isCollaborator && (!currentName || assigned !== currentName)) continue;
        result.push({
          id: `communication-${communication.id}`,
          projetoId: project.id,
          codigo: project.codigo,
          designacao: project.designacao,
          titulo: communication.assunto || 'Comunicação por resolver',
          detalhe: `Comunicação aberta${assigned ? ` · Responsável: ${communication.responsavel_equipa}` : ''}`,
          data: null,
          prioridade: 'atencao',
          tipo: 'Comunicação',
        });
      }
    }

    const rank = { critica: 0, atencao: 1, normal: 2 };
    return result.sort((a, b) => {
      const priority = rank[a.prioridade] - rank[b.prioridade];
      if (priority !== 0) return priority;
      const aDate = a.data ? new Date(`${a.data}T00:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
      const bDate = b.data ? new Date(`${b.data}T00:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
      return aDate - bDate;
    });
  }, [projetos, role, responsavelAtual]);

  const riskRows = useMemo(() => {
    return projetos
      .filter((project) => project.estado !== 'Concluído')
      .map((project) => {
        const phaseDays = dateDistance(project.entrega_fase_atual || null);
        const overdueTasks = (project.projeto_tarefas || []).filter((task: any) => {
          if (isDone(task.estado) || !task.data_fim) return false;
          const days = dateDistance(task.data_fim);
          return days !== null && days < 0;
        }).length;
        const pendingApprovals = (project.projeto_aprovacoes || []).filter((approval: any) =>
          approval.aplicavel && !isDone(approval.estado)
        ).length;
        const openCommunications = (project.projeto_registos || []).filter((communication: any) =>
          !communication.data_resolucao
        ).length;
        const openBlockers = (project.projeto_bloqueios_decisoes || []).filter((item: any) =>
          !['Resolvido', 'Cancelado'].includes(item.estado)
        ).length;

        let level: 'critico' | 'atencao' | 'normal' = 'normal';
        const reasons: string[] = [];
        if (phaseDays !== null && phaseDays < 0) reasons.push('Fase atual atrasada');
        if (overdueTasks > 0) reasons.push(`${overdueTasks} tarefa(s) atrasada(s)`);
        if (reasons.length > 0) level = 'critico';
        else {
          if (project.estado === 'Aguarda resposta DO') reasons.push('Aguarda resposta do Dono de Obra');
          if (phaseDays !== null && phaseDays <= 7) reasons.push('Prazo da fase próximo');
          if (pendingApprovals > 0) reasons.push(`${pendingApprovals} aprovação(ões) pendente(s)`);
          if (openCommunications > 0) reasons.push(`${openCommunications} comunicação(ões) aberta(s)`);
          if (openBlockers > 0) reasons.push(`${openBlockers} bloqueio(s)/decisão(ões) em aberto`);
          if (reasons.length > 0) level = 'atencao';
        }

        return {
          id: project.id,
          codigo: project.codigo,
          designacao: project.designacao,
          fase: project.fase_atual,
          level,
          reason: reasons.join(' · ') || 'Sem alertas identificados',
          deadline: project.entrega_fase_atual || null,
        };
      })
      .sort((a, b) => {
        const order = { critico: 0, atencao: 1, normal: 2 };
        return order[a.level] - order[b.level];
      });
  }, [projetos]);

  const criticalCount = items.filter((item) => item.prioridade === 'critica').length;
  const attentionCount = items.filter((item) => item.prioridade === 'atencao').length;
  const title = role === 'collaborator' ? 'As minhas tarefas' : 'A minha atenção';
  const subtitle = role === 'collaborator'
    ? 'Tarefas atribuídas com prazo ultrapassado ou próximo.'
    : 'Prazos, aprovações, decisões e comunicações que podem exigir intervenção.';

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="rounded-full bg-rose-100 px-2.5 py-1 font-semibold text-rose-700">{criticalCount} críticos</span>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800">{attentionCount} a acompanhar</span>
        </div>
      </div>

      {role !== 'collaborator' && !loadingIdentity && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Semáforo da carteira</h4>
            <div className="flex gap-3 text-[11px] text-slate-600">
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-rose-500" />{riskRows.filter((row) => row.level === 'critico').length} críticos</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" />{riskRows.filter((row) => row.level === 'atencao').length} atenção</span>
              <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />{riskRows.filter((row) => row.level === 'normal').length} normais</span>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-100">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-semibold">Projeto</th>
                  <th className="px-3 py-2 font-semibold">Fase</th>
                  <th className="px-3 py-2 font-semibold">Estado de risco</th>
                  <th className="px-3 py-2 font-semibold">Motivo</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {riskRows.slice(0, 6).map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2">
                      <span className="font-semibold text-slate-800">{row.codigo}</span>
                      <span className="ml-1 text-slate-500">{row.designacao}</span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{row.fase || '—'}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-1 font-semibold ${row.level === 'critico' ? 'bg-rose-100 text-rose-700' : row.level === 'atencao' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                        {row.level === 'critico' ? 'Crítico' : row.level === 'atencao' ? 'Atenção' : 'Normal'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{row.reason}</td>
                    <td className="px-3 py-2 text-right">
                      <Link href={`/projetos/${row.id}`} className="font-semibold text-blue-700 hover:underline">Abrir</Link>
                    </td>
                  </tr>
                ))}
                {riskRows.length === 0 && (
                  <tr><td colSpan={5} className="px-3 py-4 text-center text-slate-400">Não existem projetos ativos.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {riskRows.length > 6 && <p className="text-[11px] text-slate-500">A mostrar 6 de {riskRows.length} projetos ativos.</p>}
        </div>
      )}

      {loadingIdentity ? (
        <p className="text-sm text-slate-400 py-3">A carregar prioridades…</p>
      ) : items.length === 0 ? (
        <div className="rounded-lg bg-emerald-50 px-4 py-5 text-sm text-emerald-800">
          Não existem prioridades identificadas neste momento.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.slice(0, 8).map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${item.prioridade === 'critica' ? 'bg-rose-100 text-rose-700' : item.prioridade === 'atencao' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                    {item.tipo}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">{item.codigo}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900">{item.titulo}</p>
                <p className="text-xs text-slate-500">{item.detalhe} · {formatDate(item.data)}</p>
              </div>
              <Link href={`/projetos/${item.projetoId}`} className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                Abrir projeto
              </Link>
            </div>
          ))}
        </div>
      )}
      {items.length > 8 && (
        <p className="text-xs text-slate-500">A mostrar 8 de {items.length} prioridades identificadas.</p>
      )}
    </section>
  );
}
