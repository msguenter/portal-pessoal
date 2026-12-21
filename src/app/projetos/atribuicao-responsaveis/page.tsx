'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

type Project = { id: string; codigo: string; designacao: string };
type TeamMember = { id: string; nome: string; email: string };
type ExternalContact = { id: string; nome: string; email: string; empresa: string | null; ativo: boolean };
type AssignmentItem = {
  id: string;
  type: 'phase' | 'work' | 'approval' | 'task';
  label: string;
  context: string;
  responsible: string | null;
  externalId: string | null;
};
const typeLabels: Record<AssignmentItem['type'], string> = { phase: 'Fase', work: 'Trabalho', approval: 'Aprovação', task: 'Tarefa' };

export default function AtribuicaoResponsaveisPage() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [contacts, setContacts] = useState<ExternalContact[]>([]);
  const [projectId, setProjectId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [items, setItems] = useState<AssignmentItem[]>([]);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selectedMember = memberId.startsWith('int:')
    ? (() => {
        const member = members.find((item) => item.id === memberId.slice(4));
        return member ? { ...member, type: 'internal' as const } : null;
      })()
    : memberId.startsWith('ext:')
      ? (() => {
          const contact = contacts.find((item) => item.id === memberId.slice(4));
          return contact ? { ...contact, type: 'external' as const } : null;
        })()
      : null;
  const selectedName = selectedMember?.nome ?? '';

  useEffect(() => { void initialize(); }, []);

  async function initialize() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setAuthorized(false); setLoading(false); return; }
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
    const canManage = profile?.role === 'administrator' || profile?.role === 'manager';
    setAuthorized(canManage);
    if (!canManage) { setLoading(false); return; }
    const [{ data: projectRows, error: projectError }, { data: teamRows, error: teamError }, { data: contactRows, error: contactError }] = await Promise.all([
      supabase.from('projetos').select('id,codigo,designacao').order('codigo', { ascending: false }),
      supabase.from('equipa').select('id,nome,email').eq('ativo', true).order('nome'),
      supabase.from('projeto_contactos_externos').select('id,nome,email,empresa,ativo').order('nome'),
    ]);
    if (projectError) setError(projectError.message);
    if (teamError) setError(teamError.message);
    if (contactError) setError(contactError.message);
    setProjects(projectRows ?? []);
    setMembers(teamRows ?? []);
    setContacts(contactRows ?? []);
    setLoading(false);
  }

  async function loadProject(nextProjectId: string) {
    setProjectId(nextProjectId); setItems([]); setChecked({}); setNotice(''); setError('');
    if (!nextProjectId) return;
    setLoading(true);
    const [phases, works, approvals, tasks] = await Promise.all([
      supabase.from('projeto_prazos').select('id,fase,tecnico_responsavel,contacto_externo_id').eq('projeto_id', nextProjectId).order('ordem'),
      supabase.from('projeto_especialidades').select('id,especialidade,fase_id,tecnico_responsavel,contacto_externo_id').eq('projeto_id', nextProjectId).order('ordem'),
      supabase.from('projeto_aprovacoes').select('id,nome,tecnico_responsavel,contacto_externo_id').eq('projeto_id', nextProjectId).order('ordem'),
      supabase.from('projeto_tarefas').select('id,nome,fase_id,especialidade_id,aprovacao_id,responsavel_equipa,contacto_externo_id').eq('projeto_id', nextProjectId).order('ordem'),
    ]);
    const firstError = phases.error || works.error || approvals.error || tasks.error;
    if (firstError) { setError(firstError.message); setLoading(false); return; }
    const phaseNames = new Map((phases.data ?? []).map((row: any) => [row.id, row.fase]));
    const workNames = new Map((works.data ?? []).map((row: any) => [row.id, row.especialidade]));
    const approvalNames = new Map((approvals.data ?? []).map((row: any) => [row.id, row.nome]));
    const nextItems: AssignmentItem[] = [
      ...(phases.data ?? []).map((row: any) => ({ id: row.id, type: 'phase' as const, label: row.fase, context: 'Fases do projeto', responsible: row.tecnico_responsavel, externalId: row.contacto_externo_id })),
      ...(works.data ?? []).map((row: any) => ({ id: row.id, type: 'work' as const, label: row.especialidade, context: String(phaseNames.get(row.fase_id) ?? 'Sem fase'), responsible: row.tecnico_responsavel, externalId: row.contacto_externo_id })),
      ...(approvals.data ?? []).map((row: any) => ({ id: row.id, type: 'approval' as const, label: row.nome, context: 'Aprovações do projeto', responsible: row.tecnico_responsavel, externalId: row.contacto_externo_id })),
      ...(tasks.data ?? []).map((row: any) => ({
        id: row.id, type: 'task' as const, label: row.nome,
        context: row.especialidade_id ? String(workNames.get(row.especialidade_id) ?? 'Trabalho') : row.aprovacao_id ? String(approvalNames.get(row.aprovacao_id) ?? 'Aprovação') : row.fase_id ? String(phaseNames.get(row.fase_id) ?? 'Fase') : 'Sem grupo',
        responsible: row.responsavel_equipa, externalId: row.contacto_externo_id,
      })),
    ];
    setItems(nextItems); setLoading(false);
  }

  useEffect(() => {
    if (!selectedMember) { setChecked({}); return; }
    setChecked(Object.fromEntries(items.map((item) => [item.id, selectedMember.type === 'internal' ? item.responsible === selectedName : item.externalId === selectedMember.id])));
  }, [memberId, items, selectedMember?.type, selectedMember?.id, selectedName]);

  const groupedItems = useMemo(() => ([
    { type: 'phase' as const, title: 'Fases do projeto', rows: items.filter((item) => item.type === 'phase') },
    { type: 'work' as const, title: 'Trabalhos / Especialidades', rows: items.filter((item) => item.type === 'work') },
    { type: 'approval' as const, title: 'Aprovações', rows: items.filter((item) => item.type === 'approval') },
    { type: 'task' as const, title: 'Tarefas', rows: items.filter((item) => item.type === 'task') },
  ]), [items]);

  function toggleItem(id: string, value: boolean) { setChecked((previous) => ({ ...previous, [id]: value })); }
  function toggleGroup(type: AssignmentItem['type'], value: boolean) {
    setChecked((previous) => {
      const next = { ...previous };
      items.filter((item) => item.type === type).forEach((item) => { next[item.id] = value; });
      return next;
    });
  }

  async function saveAssignments() {
    if (!selectedMember || !selectedMember.id || !projectId) return;
    setSaving(true); setError(''); setNotice('');
    const isAssignedToSelected = (item: AssignmentItem) => selectedMember.type === 'internal'
      ? item.responsible === selectedName
      : item.externalId === selectedMember.id;
    const changes = items.filter((item) => checked[item.id] || isAssignedToSelected(item));
    const results = await Promise.all(changes.map(async (item) => {
      const assign = Boolean(checked[item.id]);
      const responsible = assign && selectedMember.type === 'internal' ? selectedName : null;
      const externalId = assign && selectedMember.type === 'external' ? (selectedMember.id ?? null) : null;
      const patch = item.type === 'task'
        ? { responsavel_equipa: responsible, contacto_externo_id: externalId }
        : { tecnico_responsavel: responsible, contacto_externo_id: externalId };
      const table = item.type === 'phase' ? 'projeto_prazos' : item.type === 'work' ? 'projeto_especialidades' : item.type === 'approval' ? 'projeto_aprovacoes' : 'projeto_tarefas';
      const { error: updateError } = await supabase.from(table).update(patch).eq('id', item.id);
      return updateError ? typeLabels[item.type] + ' — ' + item.label + ': ' + updateError.message : null;
    }));
    const failures = results.filter(Boolean) as string[];
    if (failures.length) setError('Algumas atribuições não foram guardadas:\n' + failures.join('\n'));
    else {
      setItems((previous) => previous.map((item) => ({
        ...item,
        responsible: checked[item.id] ? (selectedMember.type === 'internal' ? selectedName : null) : isAssignedToSelected(item) ? null : item.responsible,
        externalId: checked[item.id] ? (selectedMember.type === 'external' ? selectedMember.id : null) : isAssignedToSelected(item) ? null : item.externalId,
      })));
      setNotice('Atribuições guardadas com sucesso.');
    }
    setSaving(false);
  }

  const selectedCount = Object.values(checked).filter(Boolean).length;
  if (loading && authorized === null) return <div className="p-6 text-sm text-slate-500">A carregar...</div>;
  if (authorized === false) return <div className="p-6 space-y-3"><p className="text-sm text-red-600">Não tens permissões para gerir as atribuições de responsáveis.</p><Link href="/projetos" className="text-sm text-blue-600 hover:underline">Voltar aos Projetos</Link></div>;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/projetos" className="text-sm text-blue-600 hover:underline">← Voltar aos Projetos</Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Atribuição de Responsáveis</h1>
        <p className="mt-1 text-sm text-slate-500">Escolhe um projeto e um responsável — interno da Equipa ARCOS ou contacto externo — para gerir todas as suas responsabilidades num único local.</p>
      </div>
      <section className="grid gap-3 rounded-xl border border-slate-300 bg-white p-4 md:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">Projeto
          <select className="mt-1 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm" value={projectId} onChange={(event) => void loadProject(event.target.value)}>
            <option value="">Selecionar projeto...</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.codigo} · {project.designacao}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">Responsável
          <select className="mt-1 w-full rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm" value={memberId} onChange={(event) => setMemberId(event.target.value)}>
            <option value="">Selecionar responsável...</option>
            <optgroup label="Equipa ARCOS">{members.map((member) => <option key={`int:${member.id}`} value={`int:${member.id}`}>{member.nome} · Arcos</option>)}</optgroup>
            <optgroup label="Contactos externos">{contacts.map((contact) => <option key={`ext:${contact.id}`} value={`ext:${contact.id}`} disabled={!contact.ativo}>{contact.nome} · {contact.empresa || contact.email}{contact.ativo ? ' · Externo' : ' · Inativo'}</option>)}</optgroup>
          </select>
        </label>
      </section>
      {error && <div className="whitespace-pre-line rounded-lg border border-red-300 bg-red-100 px-3 py-2 text-sm text-red-600">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-300 bg-emerald-100 px-3 py-2 text-sm text-emerald-600">{notice}</div>}
      {projectId && memberId && (
        <section className="space-y-4 rounded-xl border border-slate-300 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="font-semibold text-slate-900">{selectedMember?.nome}{selectedMember?.type === 'external' ? ' · Contacto externo' : ' · Arcos'}</h2><p className="text-xs text-slate-500">{selectedCount} itens selecionados · {items.length} itens disponíveis</p></div>
            <button type="button" disabled={saving || loading} onClick={() => void saveAssignments()} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{saving ? 'A guardar...' : 'Guardar atribuições'}</button>
          </div>
          {loading ? <p className="text-sm text-slate-500">A carregar fases e tarefas...</p> : items.length === 0 ? <p className="text-sm text-slate-500">Este projeto ainda não tem fases, trabalhos, aprovações ou tarefas.</p> : (
            <>
              <div className="rounded-lg border border-blue-200 bg-blue-100/60 p-3 text-xs text-blue-800">Marca os itens que ficam atribuídos a este membro. Ao desmarcar um item que já lhe pertence, a atribuição é removida. Se um item estiver atribuído a outra pessoa e o marcares, a responsabilidade passa para o membro selecionado.</div>
              {groupedItems.map((group) => group.rows.length > 0 && (
                <div key={group.type} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                    <h3 className="text-sm font-semibold text-slate-800">{group.title} <span className="font-normal text-slate-400">({group.rows.length})</span></h3>
                    <div className="flex gap-3 text-xs"><button type="button" className="text-blue-600 hover:underline" onClick={() => toggleGroup(group.type, true)}>Selecionar todos</button><button type="button" className="text-slate-500 hover:underline" onClick={() => toggleGroup(group.type, false)}>Limpar seleção</button></div>
                  </div>
                  <div className="grid gap-2 md:grid-cols-2">
                    {group.rows.map((item) => (
                      <label key={item.id} className="flex items-start gap-2 rounded-lg border border-slate-300 p-3 text-sm hover:bg-slate-100">
                        <input type="checkbox" className="mt-0.5 rounded border-slate-400" checked={Boolean(checked[item.id])} onChange={(event) => toggleItem(item.id, event.target.checked)} />
                        <span className="min-w-0 flex-1"><span className="block font-medium text-slate-800">{item.label}</span><span className="block text-xs text-slate-500">{item.context}</span>
                          {item.responsible && <span className="mt-1 block text-xs text-slate-500">Responsável atual: {item.responsible}</span>}
                          {item.externalId && <span className="mt-1 block text-xs text-amber-600">Tem contacto externo associado; será removido ao atribuir a um membro interno.</span>}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}
