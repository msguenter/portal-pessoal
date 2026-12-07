import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createAuthClient } from '@/lib/supabase/server';
import { Resend } from 'resend';
import { calcularDataEntregaFase } from '@/lib/projetos/constants';
import { OPERATIONAL_EMAIL_RECIPIENT } from '@/lib/email';

function createReportAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error("SUPABASE_SECRET_KEY não está configurada no servidor.");
  }

  return createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface PendenciaItem {
  projetoId: string;
  projetoCodigo: string;
  projetoDesignacao: string;
  tipo: 'Coordenação' | 'Especialidade' | 'Comunicação';
  titulo: string;
  detalhe: string;
  prazo: string | null;
  diasRestantes: number | null;
}

function calcularDiasRestantes(dataStr: string | null): number | null {
  if (!dataStr) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const alvo = new Date(`${dataStr}T00:00:00`);
  if (isNaN(alvo.getTime())) return null;
  return Math.ceil((alvo.getTime() - hoje.getTime()) / (1000 * 60 * 60 * 24));
}

function badgePrazoHtml(prazo: string | null, dias: number | null): string {
  if (!prazo) return '<span style="color:#64748b;">Sem data</span>';
  if (dias !== null && dias < 0) {
    return `<span style="background:#fee2e2;color:#b91c1c;padding:2px 6px;border-radius:4px;font-weight:600;font-size:12px;">${escapeHtml(prazo)} (${Math.abs(dias)}d atraso)</span>`;
  }
  if (dias !== null && dias <= 7) {
    return `<span style="background:#fef3c7;color:#92400e;padding:2px 6px;border-radius:4px;font-weight:600;font-size:12px;">${escapeHtml(prazo)} (${dias}d)</span>`;
  }
  return `<span style="color:#334155;font-weight:500;">${escapeHtml(prazo)}</span>`;
}

function renderTabelaPendencias(itens: PendenciaItem[], baseUrl: string): string {
  if (itens.length === 0) {
    return '<p style="color:#64748b;font-size:14px;">Sem pendências ativas neste momento.</p>';
  }

  const rows = itens
    .map(
      (item) => `
      <tr style="border-bottom:1px solid #e2e8f0;">
        <td style="padding:10px 8px;font-weight:700;white-space:nowrap;">
          <a href="${baseUrl}/projetos/${item.projetoId}" style="color:#2563eb;text-decoration:none;">
            ${escapeHtml(item.projetoCodigo)}
          </a>
        </td>
        <td style="padding:10px 8px;">
          <div style="font-weight:600;color:#0f172a;">${escapeHtml(item.titulo)}</div>
          <div style="font-size:12px;color:#64748b;">${escapeHtml(item.projetoDesignacao)} • ${escapeHtml(item.detalhe)}</div>
        </td>
        <td style="padding:10px 8px;white-space:nowrap;">${badgePrazoHtml(item.prazo, item.diasRestantes)}</td>
        <td style="padding:10px 8px;white-space:nowrap;">
          <a href="${baseUrl}/projetos/${item.projetoId}" style="background:#0f172a;color:#ffffff;padding:5px 10px;border-radius:6px;text-decoration:none;font-size:12px;font-weight:500;">
            Abrir
          </a>
        </td>
      </tr>`
    )
    .join('');

  return `
    <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left;margin-top:8px;">
      <thead>
        <tr style="background:#f8fafc;color:#475569;border-bottom:2px solid #e2e8f0;">
          <th style="padding:8px;">Proj.</th>
          <th style="padding:8px;">Tarefa / Especialidade</th>
          <th style="padding:8px;">Prazo</th>
          <th style="padding:8px;">Ação</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

async function executarEnvioRelatorios(baseUrl: string, tipoEnvio: 'diario' | 'avulso' = 'diario') {
  if (!process.env.RESEND_API_KEY) {
    throw new Error('Variável RESEND_API_KEY não configurada no servidor.');
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const supabase = createReportAdminClient();
  const fromEmail = process.env.RESEND_FROM_EMAIL || 'ARCOS Projetos <onboarding@resend.dev>';

  // 1. Carregar equipa ativa e projetos não concluídos
  const campoPreferencia = tipoEnvio === 'diario' ? 'enviar_mail_diario' : 'enviar_mail_avulso';
  const [{ data: membros, error: errEq }, { data: projetos, error: errPr }, { data: contactos, error: errContactos }] = await Promise.all([
    supabase.from('equipa').select('*').eq('ativo', true).order('nome'),
    supabase
      .from('projetos')
      .select('*, projeto_prazos(*), projeto_especialidades(*), projeto_aprovacoes(*), projeto_tarefas(*), projeto_registos(*)')
      .neq('estado', 'Concluído'),
    supabase.from('projeto_contactos_externos').select('*').eq('ativo', true).eq(campoPreferencia, true).order('nome'),
  ]);

  if (errEq) throw errEq;
  if (errPr) throw errPr;
  if (errContactos) throw errContactos;

  const equipaAtiva = membros || [];
  const destinatariosInternos = equipaAtiva.filter((m: any) => m[campoPreferencia] === true);
  const contactosAtivos = contactos || [];
  const projetosAtivos = projetos || [];

  if (destinatariosInternos.length === 0 && contactosAtivos.length === 0) {
    return { enviados: 0, detalhes: ['Não há pessoas com esta preferência de envio ativa.'] };
  }

  // 2. Mapear pendências por nome do membro
  const pendenciasPorPessoa: Record<string, PendenciaItem[]> = {};
  equipaAtiva.forEach((m) => {
    pendenciasPorPessoa[m.nome.trim().toLowerCase()] = [];
  });

  for (const proj of projetosAtivos) {
    const faseAtualObj = (proj.projeto_prazos || []).find(
      (f: any) => f.fase?.toLowerCase() === proj.fase_atual?.toLowerCase()
    );
    const prazoFaseAtual = faseAtualObj
      ? calcularDataEntregaFase(
          faseAtualObj.data_inicio,
          faseAtualObj.data_fim,
          faseAtualObj.prazo_contrato_dias,
          faseAtualObj.prorrogacao_dias
        )
      : null;
    const diasFaseAtual = calcularDiasRestantes(prazoFaseAtual);

    // A) Coordenação do projeto
    if (proj.coordenador) {
      const key = proj.coordenador.trim().toLowerCase();
      if (pendenciasPorPessoa[key]) {
        pendenciasPorPessoa[key].push({
          projetoId: proj.id,
          projetoCodigo: proj.codigo,
          projetoDesignacao: proj.designacao,
          tipo: 'Coordenação',
          titulo: `Coordenação: ${proj.fase_atual} (${proj.estado})`,
          detalhe: `Com: ${(proj.com_quem_esta || []).join(', ') || 'Não definido'}`,
          prazo: prazoFaseAtual,
          diasRestantes: diasFaseAtual,
        });
      }
    }

    // B) Especialidades incluídas e pendentes/em curso
    for (const esp of proj.projeto_especialidades || []) {
      if (!esp.aplicavel || esp.estado === 'Entregue') continue;
      const resp = (esp.tecnico_responsavel || '').trim().toLowerCase();
      if (resp && pendenciasPorPessoa[resp]) {
        const prazoEsp = esp.data_fim || prazoFaseAtual;
        pendenciasPorPessoa[resp].push({
          projetoId: proj.id,
          projetoCodigo: proj.codigo,
          projetoDesignacao: proj.designacao,
          tipo: 'Especialidade',
          titulo: esp.especialidade,
          detalhe: `Estado: ${esp.estado || 'Pendente'} • Fase: ${proj.fase_atual}`,
          prazo: prazoEsp,
          diasRestantes: calcularDiasRestantes(prazoEsp),
        });
      }
    }

    // C) Responsáveis internos definidos diretamente nas fases e aprovações
    for (const phase of proj.projeto_prazos || []) {
      const resp = String(phase.tecnico_responsavel || '').trim().toLowerCase();
      if (resp && pendenciasPorPessoa[resp]) {
        pendenciasPorPessoa[resp].push({
          projetoId: proj.id, projetoCodigo: proj.codigo, projetoDesignacao: proj.designacao,
          tipo: 'Coordenação', titulo: `Fase: ${phase.fase}`,
          detalhe: `Estado do projeto: ${proj.estado || 'Em curso'}`,
          prazo: phase.data_fim || null, diasRestantes: calcularDiasRestantes(phase.data_fim || null),
        });
      }
    }
    for (const approval of proj.projeto_aprovacoes || []) {
      if (!approval.aplicavel || String(approval.estado || '').trim().toLowerCase() === 'aprovado') continue;
      const resp = String(approval.tecnico_responsavel || '').trim().toLowerCase();
      if (resp && pendenciasPorPessoa[resp]) {
        pendenciasPorPessoa[resp].push({
          projetoId: proj.id, projetoCodigo: proj.codigo, projetoDesignacao: proj.designacao,
          tipo: 'Especialidade', titulo: approval.nome,
          detalhe: `Aprovação do projeto: ${approval.estado || 'Pendente'}`,
          prazo: approval.data_aprovacao || prazoFaseAtual,
          diasRestantes: calcularDiasRestantes(approval.data_aprovacao || prazoFaseAtual),
        });
      }
    }

    // D) Tarefas herdam sempre o responsável do Trabalho ou Aprovação pai.
    for (const task of proj.projeto_tarefas || []) {
      if (['concluída', 'concluida', 'entregue', 'aprovado'].includes(String(task.estado || '').trim().toLowerCase())) continue;
      const work = (proj.projeto_especialidades || []).find((x: any) => x.id === task.especialidade_id);
      const approval = (proj.projeto_aprovacoes || []).find((x: any) => x.id === task.aprovacao_id);
      const parent = work || approval;
      const resp = String(parent?.tecnico_responsavel || '').trim().toLowerCase();
      if (!resp || parent?.contacto_externo_id || !pendenciasPorPessoa[resp]) continue;
      const phase = task.fase_id ? (proj.projeto_prazos || []).find((x: any) => x.id === task.fase_id) : null;
      pendenciasPorPessoa[resp].push({
        projetoId: proj.id,
        projetoCodigo: proj.codigo,
        projetoDesignacao: proj.designacao,
        tipo: 'Especialidade',
        titulo: task.nome,
        detalhe: `Tarefa: ${work?.especialidade || approval?.nome || 'Item do projeto'} • Estado: ${task.estado || 'Pendente'} • ${approval ? 'Aprovação do projeto' : `Fase: ${phase?.fase || proj.fase_atual}`}`,
        prazo: task.data_fim || null,
        diasRestantes: calcularDiasRestantes(task.data_fim || null),
      });
    }

    // C) Registos / Comunicações abertas atribuídas a alguém da equipa
    for (const reg of proj.projeto_registos || []) {
      if (reg.data_resolucao) continue;
      const resp = (reg.responsavel_equipa || '').trim().toLowerCase();
      if (resp && pendenciasPorPessoa[resp]) {
        pendenciasPorPessoa[resp].push({
          projetoId: proj.id,
          projetoCodigo: proj.codigo,
          projetoDesignacao: proj.designacao,
          tipo: 'Comunicação',
          titulo: `Ref. ${reg.ref || '—'}: ${reg.assunto || 'Comunicação pendente'}`,
          detalhe: `${reg.tipo_comunicacao || 'Registo'} • Fase: ${proj.fase_atual}`,
          prazo: prazoFaseAtual,
          diasRestantes: diasFaseAtual,
        });
      }
    }
  }

  // 3. Disparar emails
  const dataHojeFmt = new Date().toLocaleDateString('pt-PT', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const logs: string[] = [];
  let enviados = 0;

  for (const membro of destinatariosInternos) {
    const minhasPendencias = pendenciasPorPessoa[membro.nome.trim().toLowerCase()] || [];
    const isCoordenador = membro.papel === 'coordenador';

    // Membros técnicos só recebem se tiverem algo pendente (coordenador recebe sempre o resumo geral)
    if (!isCoordenador && minhasPendencias.length === 0) {
      logs.push(`${membro.nome} (${membro.email}): sem pendências, email ignorado.`);
      continue;
    }

    const tituloRelatorio = tipoEnvio === 'diario' ? 'Relatório Diário de Projetos' : 'Relatório de Projetos';
    let htmlSecaoEquipa = '';
    if (isCoordenador) {
      const outrosMembros = equipaAtiva.filter((m) => m.id !== membro.id);
      const blocosEquipa = outrosMembros
        .map((outro) => {
          const listaOutro = pendenciasPorPessoa[outro.nome.toLowerCase()] || [];
          return `
            <div style="margin-top:20px;padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
              <h3 style="margin:0 0 6px 0;font-size:15px;color:#0f172a;">
                ${escapeHtml(outro.nome)} <span style="font-weight:400;color:#64748b;font-size:13px;">(${listaOutro.length} pendentes)</span>
              </h3>
              ${renderTabelaPendencias(listaOutro, baseUrl)}
            </div>`;
        })
        .join('');

      htmlSecaoEquipa = `
        <hr style="border:none;border-top:1px solid #cbd5e1;margin:28px 0;" />
        <h2 style="font-size:17px;color:#0f172a;margin-bottom:4px;">Visão Geral da Equipa</h2>
        <p style="font-size:13px;color:#64748b;margin-top:0;">Resumo consolidado das pendências de todos os membros ativos.</p>
        ${blocosEquipa}
      `;
    }

    const html = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:720px;margin:0 auto;color:#1e293b;padding:20px;">
        <div style="border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:20px;">
          <h1 style="margin:0;font-size:20px;color:#0f172a;">ARCOS • ${tituloRelatorio}</h1>
          <p style="margin:4px 0 0 0;font-size:13px;color:#64748b;text-transform:capitalize;">${dataHojeFmt}</p>
        </div>

        <p style="font-size:14px;">Olá <strong>${escapeHtml(membro.nome)}</strong>, segue o resumo do que tens pendente nos projetos ativos:</p>

        <h2 style="font-size:16px;color:#0f172a;margin-top:20px;">As Tuas Pendências (${minhasPendencias.length})</h2>
        ${renderTabelaPendencias(minhasPendencias, baseUrl)}

        ${htmlSecaoEquipa}

        <div style="margin-top:28px;padding-top:16px;border-top:1px solid #e2e8f0;text-align:center;">
          <a href="${baseUrl}/projetos" style="display:inline-block;background:#2563eb;color:#ffffff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;">
            Abrir Portal de Projetos
          </a>
        </div>
      </div>
    `;

    const { error: sendError } = await resend.emails.send({
      from: fromEmail,
      to: OPERATIONAL_EMAIL_RECIPIENT,
      subject: `[ARCOS] ${tipoEnvio === 'diario' ? 'Relatório Diário' : 'Relatório Avulso'} • ${minhasPendencias.length} pendência(s) — ${new Date().toLocaleDateString('pt-PT')}`,
      html,
    });

    if (sendError) {
      logs.push(`Erro ao enviar para ${membro.email}: ${sendError.message}`);
    } else {
      enviados++;
      logs.push(`Enviado para ${membro.nome} (${membro.email})`);
    }
  }


  // 4. Contactos externos: enviar apenas o resumo das fases, trabalhos e tarefas
  // que lhes estão efetivamente atribuídos.
  for (const contacto of contactosAtivos) {
    const linhas: string[] = [];
    for (const proj of projetosAtivos) {
      const tasks = proj.projeto_tarefas || [];
      const phases = proj.projeto_prazos || [];
      const works = proj.projeto_especialidades || [];
      const approvals = proj.projeto_aprovacoes || [];

      for (const task of tasks) {
        const work = works.find((x: any) => x.id === task.especialidade_id);
        const approval = approvals.find((x: any) => x.id === task.aprovacao_id);
        const parent = work || approval;
        const assignedToContact = parent?.contacto_externo_id === contacto.id;
        if (!assignedToContact) continue;
        const phase = task.fase_id ? phases.find((x: any) => x.id === task.fase_id) : null;
        const parentName = work?.especialidade || approval?.nome || 'Item do projeto';
        linhas.push(`<tr>
          <td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(proj.codigo)} · ${escapeHtml(proj.designacao)}<br><span style="color:#64748b">${escapeHtml(work ? (phase?.fase || 'Fase') : 'Aprovação do projeto')}</span></td>
          <td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(parentName)}<br><strong>${escapeHtml(task.nome)}</strong></td>
          <td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(task.estado || 'Pendente')}</td>
          <td style="padding:9px;border-bottom:1px solid #e2e8f0;white-space:nowrap">${escapeHtml(task.data_fim || 'Por definir')}</td>
        </tr>`);
      }

      // Também incluir atribuições feitas diretamente a uma fase, trabalho ou aprovação,
      // mesmo quando ainda não existem tarefas associadas.
      for (const phase of phases.filter((x: any) => x.contacto_externo_id === contacto.id)) {
        linhas.push(`<tr><td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(proj.codigo)} · ${escapeHtml(proj.designacao)}</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">Fase: ${escapeHtml(phase.fase)}</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">Atribuído</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(phase.data_fim || 'Por definir')}</td></tr>`);
      }
      for (const work of works.filter((x: any) => x.contacto_externo_id === contacto.id)) {
        const childTasks = tasks.filter((t: any) => t.especialidade_id === work.id);
        if (childTasks.length === 0) linhas.push(`<tr><td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(proj.codigo)} · ${escapeHtml(proj.designacao)}</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">Trabalho: ${escapeHtml(work.especialidade)}</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(work.estado || 'Pendente')}</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(work.data_fim || 'Por definir')}</td></tr>`);
      }
      for (const approval of approvals.filter((x: any) => x.contacto_externo_id === contacto.id)) {
        const childTasks = tasks.filter((t: any) => t.aprovacao_id === approval.id);
        if (childTasks.length === 0) linhas.push(`<tr><td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(proj.codigo)} · ${escapeHtml(proj.designacao)}</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">Aprovação: ${escapeHtml(approval.nome)}</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(approval.estado || 'Pendente')}</td><td style="padding:9px;border-bottom:1px solid #e2e8f0">${escapeHtml(approval.data_aprovacao || 'Por definir')}</td></tr>`);
      }
    }

    if (linhas.length === 0) {
      logs.push(`${contacto.nome} (${contacto.email}): sem atribuições, email ignorado.`);
      continue;
    }

    const html = `<div style="font-family:Arial,sans-serif;max-width:760px;margin:auto;color:#0f172a">
      <h2>ARCOS • Relatório de Projetos</h2>
      <p>Olá ${escapeHtml(contacto.nome)}, segue o resumo das tuas atribuições nos projetos ativos.</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left">
        <thead><tr style="background:#f1f5f9"><th style="padding:9px">Projeto / Fase</th><th style="padding:9px">Trabalho / Tarefa</th><th style="padding:9px">Estado</th><th style="padding:9px">Fim</th></tr></thead>
        <tbody>${linhas.join('')}</tbody>
      </table>
      <p style="margin-top:24px;color:#64748b;font-size:12px">Mensagem enviada através do Portal Pessoal • ARCOS Projetos</p>
    </div>`;
    const { error: sendError } = await resend.emails.send({
      from: fromEmail,
      to: OPERATIONAL_EMAIL_RECIPIENT,
      subject: tipoEnvio === 'diario' ? '[ARCOS] Relatório Diário de Projetos' : '[ARCOS] Relatório de Projetos',
      html,
    });
    if (sendError) logs.push(`Erro ao enviar para ${contacto.email}: ${sendError.message}`);
    else { enviados++; logs.push(`Enviado para ${contacto.nome} (${contacto.email})`); }
  }

  return { enviados, detalhes: logs };
}

// GET: Chamado pelo Agendamento Automático (GitHub Actions / Vercel Cron)
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return NextResponse.json({ error: 'CRON_SECRET não está configurado.' }, { status: 503 });
  }

  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
    const result = await executarEnvioRelatorios(baseUrl);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}

// POST: Chamado manualmente pelo botão no Portal
export async function POST(req: NextRequest) {
  try {
    const authClient = await createAuthClient();
    const { data: claimsData, error: claimsError } = await authClient.auth.getClaims();
    const claims = claimsData?.claims;

    if (claimsError || !claims?.sub) {
      return NextResponse.json({ error: 'Autenticação necessária.' }, { status: 401 });
    }

    const { data: profile, error: profileError } = await authClient
      .from('profiles')
      .select('role,is_active')
      .eq('id', claims.sub)
      .maybeSingle();

    if (profileError || !profile || !profile.is_active || !['administrator', 'manager'].includes(profile.role || '')) {
      return NextResponse.json({ error: 'Apenas Administradores ou Gestores podem executar o relatório manualmente.' }, { status: 403 });
    }

    await req.json().catch(() => ({}));
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
    const result = await executarEnvioRelatorios(baseUrl, 'avulso');
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}