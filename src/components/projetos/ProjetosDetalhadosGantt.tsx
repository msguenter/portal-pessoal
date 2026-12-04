'use client';

import { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer } from 'recharts';

type Props = { projetos: any[]; equipa: any[] };

function toTs(value: string | null | undefined) {
  if (!value) return null;
  const ts = new Date(`${value}T00:00:00`).getTime();
  return Number.isFinite(ts) ? ts : null;
}

function Gantt({ title, subtitle, rows }: { title: string; subtitle: string; rows: any[] }) {
  const prepared = useMemo(() => {
    const day = 86400000;
    const valid = rows.map((r) => {
      const start = toTs(r.start);
      const end = toTs(r.end) ?? start;
      return start === null ? null : { ...r, startTs: start, endTs: Math.max(start + day, end ?? start + day) };
    }).filter(Boolean) as any[];
    if (!valid.length) return { data: [], min: 0, today: null, height: 170 };
    const min = Math.min(...valid.map((r) => r.startTs));
    const todayTs = new Date(); todayTs.setHours(0, 0, 0, 0);
    const data = valid.sort((a, b) => a.startTs - b.startTs).map((r) => ({
      ...r,
      offset: Math.max(0, Math.round((r.startTs - min) / day)),
      duration: Math.max(1, Math.round((r.endTs - r.startTs) / day)),
    }));
    return { data, min, today: Math.round((todayTs.getTime() - min) / day), height: Math.max(190, data.length * 38 + 55) };
  }, [rows]);
  if (!prepared.data.length) return <section className="rounded-xl border border-slate-200 bg-white p-4"><h3 className="text-sm font-bold">{title}</h3><p className="mt-1 text-xs text-slate-500">{subtitle}</p><p className="py-8 text-center text-sm text-slate-500">Não existem etapas com data de início definida para esta seleção.</p></section>;
  const tick = (offset: number) => new Date(prepared.min + offset * 86400000).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' });
  return <section className="rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="text-sm font-bold text-slate-900">{title}</h3><p className="mb-3 text-xs text-slate-500">{subtitle}</p>
    <div style={{ height: prepared.height }}><ResponsiveContainer width="100%" height="100%"><BarChart data={prepared.data} layout="vertical" margin={{ left: 8, right: 24, top: 8 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
      <XAxis type="number" domain={[0, (max: number) => Math.max(max, (prepared.today ?? 0) + 7)]} tickFormatter={tick} tick={{ fontSize: 11 }} />
      <YAxis type="category" dataKey="label" width={230} tick={{ fontSize: 11 }} />
      <Tooltip labelFormatter={(_, payload) => payload?.[0]?.payload?.label || ''} formatter={(value: any, name: any, props: any) => name === 'Período' ? [`${props.payload.start} → ${props.payload.end || 'por definir'}`, 'Datas'] : [props.payload.start, 'Início']} />
      <Bar dataKey="offset" stackId="timeline" fill="transparent" name="Início" />
      <Bar dataKey="duration" stackId="timeline" fill="#2563eb" radius={[3, 3, 3, 3]} name="Período" />
      {prepared.today !== null && <ReferenceLine x={prepared.today} stroke="#e11d48" strokeDasharray="4 4" />}
    </BarChart></ResponsiveContainer></div>
  </section>;
}

export default function ProjetosDetalhadosGantt({ projetos, equipa }: Props) {
  const [projetoId, setProjetoId] = useState('');
  const [colaborador, setColaborador] = useState('');

  const projectRows = useMemo(() => {
    const p = projetos.find((x) => x.id === projetoId);
    if (!p) return [];
    const rows: any[] = [];
    const phases = p.projeto_prazos || [];
    const works = p.projeto_especialidades || [];
    const approvals = p.projeto_aprovacoes || [];
    const tasks = p.projeto_tarefas || [];
    phases.forEach((phase: any) => rows.push({ label: `Fase · ${phase.fase}`, start: phase.data_inicio, end: phase.data_fim, level: 0 }));
    works.forEach((work: any) => {
      rows.push({ label: `  Trabalho · ${work.especialidade}`, start: work.data_inicio, end: work.data_fim, level: 1 });
      tasks.filter((t: any) => t.especialidade_id === work.id).forEach((task: any) => rows.push({ label: `    Tarefa · ${task.nome}`, start: task.data_inicio, end: task.data_fim, level: 2 }));
    });
    approvals.forEach((approval: any) => {
      rows.push({ label: `  Aprovação · ${approval.nome}`, start: approval.data_submissao || approval.data_aprovacao, end: approval.data_aprovacao || approval.data_submissao, level: 1 });
      tasks.filter((t: any) => t.aprovacao_id === approval.id).forEach((task: any) => rows.push({ label: `    Tarefa · ${task.nome}`, start: task.data_inicio, end: task.data_fim, level: 2 }));
    });
    return rows;
  }, [projetos, projetoId]);

  const collaboratorRows = useMemo(() => {
    if (!colaborador) return [];
    const rows: any[] = [];
    projetos.forEach((p: any) => {
      const phases = p.projeto_prazos || [];
      const works = p.projeto_especialidades || [];
      const approvals = p.projeto_aprovacoes || [];
      const tasks = p.projeto_tarefas || [];
      phases.filter((x: any) => x.tecnico_responsavel === colaborador).forEach((x: any) => rows.push({ label: `${p.codigo} · Fase · ${x.fase}`, start: x.data_inicio, end: x.data_fim }));
      works.filter((x: any) => x.tecnico_responsavel === colaborador).forEach((x: any) => {
        rows.push({ label: `${p.codigo} · Trabalho · ${x.especialidade}`, start: x.data_inicio, end: x.data_fim });
        tasks.filter((t: any) => t.especialidade_id === x.id).forEach((t: any) => rows.push({ label: `${p.codigo} · Tarefa · ${t.nome}`, start: t.data_inicio, end: t.data_fim }));
      });
      approvals.filter((x: any) => x.tecnico_responsavel === colaborador).forEach((x: any) => {
        rows.push({ label: `${p.codigo} · Aprovação · ${x.nome}`, start: x.data_submissao || x.data_aprovacao, end: x.data_aprovacao || x.data_submissao });
        tasks.filter((t: any) => t.aprovacao_id === x.id).forEach((t: any) => rows.push({ label: `${p.codigo} · Tarefa · ${t.nome}`, start: t.data_inicio, end: t.data_fim }));
      });
    });
    return rows;
  }, [projetos, colaborador]);

  return <div className="space-y-5">
    <Gantt title="Gantt global — todos os projetos" subtitle="Cronograma geral da carteira, considerando o início e a entrega prevista de cada projeto." rows={projetos.filter((p) => p.estado !== 'Concluído').map((p) => ({ label: `${p.codigo} · ${p.designacao}`, start: p.data_inicio || (p.projeto_prazos || []).map((x: any) => x.data_inicio).filter(Boolean).sort()[0], end: p.entrega_fase_atual || (p.projeto_prazos || []).map((x: any) => x.data_fim).filter(Boolean).sort().slice(-1)[0] }))} />
    <section className="space-y-3">
      <div className="max-w-xl"><label className="block text-xs font-medium text-slate-600 mb-1">Selecionar projeto</label><select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={projetoId} onChange={(e) => setProjetoId(e.target.value)}><option value="">Escolher projeto…</option>{projetos.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.designacao}</option>)}</select></div>
      {projetoId && <Gantt title="Gantt do projeto" subtitle="Fases, trabalhos, aprovações e tarefas do projeto selecionado." rows={projectRows} />}
    </section>
    <section className="space-y-3">
      <div className="max-w-xl"><label className="block text-xs font-medium text-slate-600 mb-1">Selecionar colaborador</label><select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={colaborador} onChange={(e) => setColaborador(e.target.value)}><option value="">Escolher colaborador…</option>{equipa.map((m) => <option key={m.id} value={m.nome}>{m.nome}</option>)}</select></div>
      {colaborador && <Gantt title={`Gantt do colaborador — ${colaborador}`} subtitle="Etapas e tarefas dos projetos em que esta pessoa é responsável, incluindo as tarefas que herdam a responsabilidade do elemento pai." rows={collaboratorRows} />}
    </section>
  </div>;
}
