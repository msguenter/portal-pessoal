'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

type Issue = {
  id: string;
  projetoId: string;
  codigo: string;
  projeto: string;
  categoria: string;
  regra: string;
  elemento: string;
  detalhe: string;
  href: string;
};

const IN_PROGRESS = ['em curso', 'em andamento', 'em execução', 'em execucao', 'em progresso'];
const COMPLETED = ['concluída', 'concluida', 'concluído', 'concluido', 'aprovado', 'entregue', 'finalizado', 'finalizada'];
const normalized = (value: unknown) => String(value ?? '').trim().toLowerCase();
const hasResponsible = (row: any) => Boolean(String(row.tecnico_responsavel || row.responsavel_equipa || '').trim() || row.contacto_externo_id);
const needsDates = (state: unknown) => IN_PROGRESS.includes(normalized(state)) || COMPLETED.includes(normalized(state));

export default function DataQualityPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [category, setCategory] = useState('Todas');
  const [projectFilter, setProjectFilter] = useState('Todos');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const { data: profile } = await supabase.from('profiles').select('role, is_active').eq('id', user.id).maybeSingle();
      if (!active) return;
      if (!profile?.is_active || !['administrator', 'manager'].includes(profile.role || '')) {
        router.replace('/projetos');
        return;
      }
      const { data: projects, error: projectError } = await supabase
        .from('projetos')
        .select('id, codigo, designacao, estado, fase_atual, coordenador, data_inicio, data_fim')
        .order('codigo', { ascending: true });
      if (projectError || !projects?.length) {
        setIssues([]);
        setLoading(false);
        return;
      }
      const ids = projects.map((p: any) => p.id);
      const [phasesResult, worksResult, approvalsResult, tasksResult] = await Promise.all([
        supabase.from('projeto_prazos').select('*').in('projeto_id', ids),
        supabase.from('projeto_especialidades').select('*').in('projeto_id', ids),
        supabase.from('projeto_aprovacoes').select('*').in('projeto_id', ids),
        supabase.from('projeto_tarefas').select('*').in('projeto_id', ids),
      ]);
      if (!active) return;
      const projectById = new Map(projects.map((p: any) => [p.id, p]));
      const found: Issue[] = [];
      const add = (projectId: string, categoria: string, regra: string, elemento: string, detalhe: string, anchor: string) => {
        const project: any = projectById.get(projectId);
        if (!project) return;
        found.push({
          id: `${projectId}-${anchor}-${found.length}`,
          projetoId: projectId,
          codigo: project.codigo || '—',
          projeto: project.designacao || '',
          categoria, regra, elemento, detalhe,
          href: `/projetos/${projectId}${anchor === 'fase' || anchor === 'trabalho' || anchor === 'aprovacao' || anchor === 'tarefa' ? '?tab=planeamento' : ''}`,
        });
      };

      for (const project of projects as any[]) {
        const activeProject = !['concluído', 'concluido', 'cancelado', 'arquivado'].includes(normalized(project.estado));
        if (!String(project.coordenador || '').trim()) add(project.id, 'Responsáveis', 'Projeto sem coordenador', 'Projeto', 'Não existe coordenador atribuído ao projeto.', 'projeto');
        if (activeProject && !project.data_inicio) add(project.id, 'Datas', 'Projeto sem data de início', 'Projeto', 'O projeto está ativo, mas não tem data de início.', 'projeto');
        if (COMPLETED.includes(normalized(project.estado)) && !project.data_fim) add(project.id, 'Datas', 'Projeto concluído sem data de fim', 'Projeto', 'O estado está concluído, mas falta a data de fim.', 'projeto');
      }

      for (const row of phasesResult.data || []) {
        const project: any = projectById.get(row.projeto_id);
        if (!project) continue;
        const isCurrent = normalized(project.fase_atual) === normalized(row.fase);
        const phaseActive = isCurrent && !['concluído', 'concluido', 'cancelado'].includes(normalized(project.estado));
        if (!hasResponsible(row)) add(row.projeto_id, 'Responsáveis', 'Etapa sem responsável', row.fase || 'Etapa', 'A etapa não tem responsável interno nem contacto externo.', 'fase');
        if ((phaseActive || row.data_inicio || row.data_fim) && !row.data_inicio) add(row.projeto_id, 'Datas', 'Etapa sem data de início', row.fase || 'Etapa', 'A etapa está ativa ou já tem datas parcialmente preenchidas, mas falta a data de início.', 'fase');
        if ((phaseActive || row.data_inicio || row.data_fim) && !row.data_fim) add(row.projeto_id, 'Datas', 'Etapa sem data de fim', row.fase || 'Etapa', 'A etapa está ativa ou já tem datas parcialmente preenchidas, mas falta a data de fim.', 'fase');
      }

      for (const row of worksResult.data || []) {
        if (row.aplicavel === false) continue;
        const label = row.especialidade || 'Trabalho';
        if (!hasResponsible(row)) add(row.projeto_id, 'Responsáveis', 'Trabalho sem responsável', label, 'O trabalho aplicável não tem responsável atribuído.', 'trabalho');
        if (needsDates(row.estado)) {
          if (!row.data_inicio) add(row.projeto_id, 'Datas', 'Trabalho em curso/concluído sem início', label, `Estado: ${row.estado}. Falta a data de início.`, 'trabalho');
          if (!row.data_fim) add(row.projeto_id, 'Datas', 'Trabalho em curso/concluído sem fim', label, `Estado: ${row.estado}. Falta a data de fim.`, 'trabalho');
        }
      }

      for (const row of approvalsResult.data || []) {
        if (row.aplicavel === false) continue;
        const label = row.nome || 'Aprovação';
        if (!hasResponsible(row)) add(row.projeto_id, 'Responsáveis', 'Aprovação sem responsável', label, 'A aprovação aplicável não tem responsável interno nem contacto externo associado.', 'aprovacao');
        if (['submetido', 'aprovado'].includes(normalized(row.estado)) && !row.data_submissao) add(row.projeto_id, 'Datas', 'Aprovação sem data de submissão', label, `Estado: ${row.estado}. Falta a data de submissão.`, 'aprovacao');
        if (COMPLETED.includes(normalized(row.estado)) && !row.data_aprovacao) add(row.projeto_id, 'Datas', 'Aprovação concluída sem data', label, 'A aprovação está concluída, mas falta a data de aprovação.', 'aprovacao');
      }

      for (const row of tasksResult.data || []) {
        const label = row.nome || 'Tarefa';
        if (!hasResponsible(row)) add(row.projeto_id, 'Responsáveis', 'Tarefa sem responsável', label, 'A tarefa não tem responsável interno nem contacto externo.', 'tarefa');
        if (needsDates(row.estado)) {
          if (!row.data_inicio) add(row.projeto_id, 'Datas', 'Tarefa em curso/concluída sem início', label, `Estado: ${row.estado}. Falta a data de início.`, 'tarefa');
          if (!row.data_fim) add(row.projeto_id, 'Datas', 'Tarefa em curso/concluída sem fim', label, `Estado: ${row.estado}. Falta a data de fim.`, 'tarefa');
        }
      }

      setIssues(found);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [router]);

  const projects = useMemo(() => [...new Set(issues.map((item) => item.codigo))].sort(), [issues]);
  const categories = useMemo(() => ['Todas', ...new Set(issues.map((item) => item.categoria))], [issues]);
  const visible = useMemo(() => issues.filter((item) => {
    const matchesCategory = category === 'Todas' || item.categoria === category;
    const matchesProject = projectFilter === 'Todos' || item.codigo === projectFilter;
    const term = normalized(search);
    const matchesSearch = !term || [item.codigo, item.projeto, item.regra, item.elemento, item.detalhe].some((value) => normalized(value).includes(term));
    return matchesCategory && matchesProject && matchesSearch;
  }), [issues, category, projectFilter, search]);
  const responsibleCount = issues.filter((item) => item.categoria === 'Responsáveis').length;
  const dateCount = issues.filter((item) => item.categoria === 'Datas').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">ARCOS · Controlo de dados</div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Data Quality</h1>
          <p className="mt-1 text-sm text-slate-500">Falhas de preenchimento e consistência nos projetos. Acesso reservado a Gestores e Administradores.</p>
        </div>
        <Link href="/projetos" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Voltar aos projetos</Link>
      </div>

      <section className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
        <h2 className="text-sm font-bold text-slate-900">Regras consideradas nesta análise</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li><strong>Projetos:</strong> coordenador obrigatório; data de início nos projetos ativos; data de fim nos projetos concluídos.</li>
          <li><strong>Etapas:</strong> responsável interno ou contacto externo; início e fim quando a etapa é a atual e o projeto não está concluído/cancelado, ou quando já existe alguma data preenchida.</li>
          <li><strong>Trabalhos/especialidades aplicáveis:</strong> responsável obrigatório; início e fim quando o estado indica Em curso ou Concluído.</li>
          <li><strong>Aprovações aplicáveis:</strong> responsável obrigatório; data de submissão nos estados Submetido/Aprovado; data de aprovação quando concluída.</li>
          <li><strong>Tarefas:</strong> responsável obrigatório; início e fim quando o estado indica Em curso ou Concluído.</li>
          <li><strong>Responsável válido:</strong> basta existir responsável interno (técnico/equipa) ou um contacto externo associado. Registos marcados como não aplicáveis são excluídos nas especialidades e aprovações.</li>
          <li><strong>Estados:</strong> a comparação ignora maiúsculas/minúsculas e espaços; considera variantes de Em curso e Concluído, incluindo Aprovado, Entregue e Finalizado.</li>
        </ul>
        <p className="mt-3 text-xs text-slate-500">A análise é informativa: identifica campos em falta, não altera nem bloqueia automaticamente os registos.</p>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="text-xs text-slate-500">Falhas em aberto</div><div className="mt-1 text-2xl font-bold tabular-nums">{issues.length}</div></div>
        <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="text-xs text-slate-500">Responsáveis em falta</div><div className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{responsibleCount}</div></div>
        <div className="rounded-xl border border-slate-200 bg-white p-4"><div className="text-xs text-slate-500">Datas em falta</div><div className="mt-1 text-2xl font-bold tabular-nums text-rose-700">{dateCount}</div></div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-40 flex-1 text-xs font-medium text-slate-600">Categoria
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              {categories.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="min-w-40 flex-1 text-xs font-medium text-slate-600">Projeto
            <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option>Todos</option>
              {projects.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="min-w-48 flex-[2] text-xs font-medium text-slate-600">Pesquisar
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Projeto, regra, tarefa..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">Pontos por corrigir</h2>
          <span className="text-xs text-slate-500">{visible.length} ocorrência(s)</span>
        </div>
        {loading ? <p className="p-6 text-sm text-slate-500">A analisar os projetos…</p> : visible.length === 0 ? (
          <div className="p-8 text-center text-sm text-emerald-700">Não foram encontradas falhas para os filtros selecionados.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visible.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">{item.categoria}</span>
                    <span className="text-xs font-semibold text-slate-500">{item.codigo}</span>
                    <span className="text-xs text-slate-400">{item.projeto}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">{item.regra}</div>
                  <div className="text-xs text-slate-600">{item.elemento} · {item.detalhe}</div>
                </div>
                <Link href={item.href} className="shrink-0 rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50">Abrir registo</Link>
              </div>
            ))}
          </div>
        )}
      </section>
      <p className="text-xs text-slate-400">As validações são executadas automaticamente ao abrir esta página. As categorias e regras estão organizadas no código para permitir acrescentar novas verificações sem alterar os dados dos projetos.</p>
    </div>
  );
}
