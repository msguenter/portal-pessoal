'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ProjetosCharts from '@/components/projetos/ProjetosCharts';
import ProjetosDetalhadosGantt from '@/components/projetos/ProjetosDetalhadosGantt';
import ProjetosAttentionPanel from '@/components/projetos/ProjetosAttentionPanel';
import { calcularDataEntregaFase } from '@/lib/projetos/constants';

export default function GestaoProjetosPage() {
  const router = useRouter();
  const [projetos, setProjetos] = useState<any[]>([]);
  const [equipa, setEquipa] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const { data: profile } = await supabase.from('profiles').select('role,is_active').eq('id', user.id).maybeSingle();
      if (!profile?.is_active || !['administrator', 'manager', 'collaborator'].includes(profile.role || '')) {
        router.replace('/projetos');
        return;
      }
      if (!active) return;
      setAuthorized(true);
      const [{ data: rows }, { data: members }] = await Promise.all([
        supabase.from('projetos')
          .select('*, projeto_prazos(*), projeto_especialidades(*), projeto_aprovacoes(*), projeto_tarefas(*), projeto_registos(*), projeto_bloqueios_decisoes(*)')
          .order('codigo', { ascending: false }),
        supabase.from('equipa').select('*').order('nome'),
      ]);
      if (!active) return;
      const mapped = (rows || []).map((p: any) => {
        const regs = p.projeto_registos || [];
        const currentPhase = (p.projeto_prazos || []).find((phase: any) =>
          phase.fase?.toLowerCase() === p.fase_atual?.toLowerCase()
        );
        return {
          ...p,
          entrega_fase_atual: currentPhase
            ? calcularDataEntregaFase(currentPhase.data_inicio, currentPhase.data_fim, currentPhase.prazo_contrato_dias, currentPhase.prorrogacao_dias)
            : null,
          registos_count: regs.length,
          pendentes_count: regs.filter((r: any) => !r.data_resolucao).length,
        };
      });
      setProjetos(mapped);
      setEquipa(members || []);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [router]);

  if (!authorized) return <div className="p-8 text-sm text-slate-500">A validar acesso...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Gestão de Projetos</h1>
          <p className="text-sm text-slate-500">Visão global da carteira, riscos, prazos e prioridades ARCOS.</p>
        </div>
        <Link href="/projetos" className="rounded-lg border border-slate-400 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
          ← Lista de Projetos
        </Link>
      </div>
      {loading ? (
        <div className="rounded-xl border border-slate-300 bg-white p-8 text-center text-sm text-slate-500">A carregar indicadores...</div>
      ) : (
        <div className="space-y-5">
          <ProjetosCharts projetos={projetos} equipa={equipa} />
          <ProjetosDetalhadosGantt projetos={projetos} equipa={equipa} />
          <ProjetosAttentionPanel projetos={projetos} />
        </div>
      )}
    </div>
  );
}
