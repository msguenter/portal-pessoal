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
  return ['concluida', 'concluído', 'concluido', 'entregue', 'aprovado', 'resolvido'].includes(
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
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const isCollaborator = role === 'collaborator';
    const currentName = responsavelAtual.trim().toLowerCase();
    const result: AttentionItem[] = [];

    for (const project of projetos) {
      if (project.estado === 'Concluído') continue;
      const projectLabel = `${project.codigo} · ${project.designacao}`;
      const phaseDeadline = project.entrega_fase_atual || null;
      const phaseDays = dateDistance(phaseDeadline);
      const projectIsMine = String(project.coordenador || '').trim().toLowerCase() === currentName;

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

      for (const task of project.projeto_tarefas || []) {
        if (isDone(task.estado)) continue;
        const assigned = String(task.responsavel_equipa || '').trim().toLowerCase();
        if (isCollaborator && (!currentName || assigned !== currentName)) continue;
        const days = dateDistance(task.data_fim || null);
        if (days !== null && days > 7) continue;
        if (isCollaborator && !assigned) continue;

        const phase = (project.projeto_prazos || []).find((p: any) => p.id === task.fase_id);
        result.push({
          id: `task-${task.id}`,
          projetoId: project.id,
          codigo: project.codigo,
          designacao: project.designacao,
          titulo: task.nome,
          detalhe: `Tarefa · ${phase?.fase || project.fase_atual} · ${task.estado || 'Pendente'}`,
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
            detalhe: `Fase: ${(project.projeto_prazos || []).find((p: any) => p.id === approval.fase_id)?.fase || 'Não identificada'} · Estado: ${approval.estado || 'Pendente'}`,
            data: approval.data_submissao || null,
            prioridade: 'atencao',
            tipo: 'Aprovação',
          });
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

      if (isCollaborator && projectIsMine) {
        // A coordenação não é atribuída ao colaborador; não criar itens sem ação operacional.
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
