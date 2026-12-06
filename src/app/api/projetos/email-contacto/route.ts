import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { Resend } from "resend";
import { createClient } from "@/lib/supabase/server";
import { OPERATIONAL_EMAIL_RECIPIENT } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configuração administrativa do Supabase em falta.");
  return createSupabaseAdmin(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function POST(request: NextRequest) {
  try {
    const authClient = await createClient();
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });

    const { data: profile } = await authClient.from("profiles")
      .select("role, display_name, is_active").eq("id", user.id).maybeSingle();
    if (!profile?.is_active || !["administrator", "manager"].includes(profile.role)) {
      return NextResponse.json({ error: "Apenas Administradores ou Gestores podem enviar emails externos." }, { status: 403 });
    }

    const body = await request.json();
    const projetoId = typeof body.projetoId === "string" ? body.projetoId : "";
    const contactoId = typeof body.contactoId === "string" ? body.contactoId : "";
    const mensagem = typeof body.mensagem === "string" ? body.mensagem.trim().slice(0, 5000) : "";
    if (!projetoId || !contactoId) return NextResponse.json({ error: "Projeto ou contacto inválido." }, { status: 400 });

    const admin = getAdminClient();
    const [{ data: projeto, error: projectError }, { data: contacto, error: contactError }] = await Promise.all([
      admin.from("projetos").select("id, codigo, designacao, coordenador").eq("id", projetoId).maybeSingle(),
      admin.from("projeto_contactos_externos").select("id, nome, email, ativo").eq("id", contactoId).maybeSingle(),
    ]);
    if (projectError || !projeto) return NextResponse.json({ error: "Projeto não encontrado." }, { status: 404 });
    if (contactError || !contacto?.ativo || !contacto.email) return NextResponse.json({ error: "Contacto externo inválido ou inativo." }, { status: 404 });

    // A coordinator may send only for projects explicitly assigned to them; admins retain global oversight.
    if (profile.role !== "administrator") {
      const coordinator = String(projeto.coordenador ?? "").trim().toLowerCase();
      const displayName = String(profile.display_name ?? "").trim().toLowerCase();
      const email = String(user.email ?? "").trim().toLowerCase();
      const { data: teamMember } = await admin.from("equipa").select("nome, email")
        .eq("ativo", true).ilike("email", email).maybeSingle();
      const teamName = String(teamMember?.nome ?? "").trim().toLowerCase();
      const isCoordinator = Boolean(coordinator && (
        coordinator === displayName || coordinator === email || (teamName && coordinator === teamName)
      ));
      if (!isCoordinator) return NextResponse.json({ error: "Só o coordenador deste projeto pode enviar emails aos contactos externos." }, { status: 403 });
    }

    const { data: tasks, error: tasksError } = await admin.from("projeto_tarefas")
      .select("id, nome, estado, data_inicio, data_fim, especialidade_id, aprovacao_id, contacto_externo_id")
      .eq("projeto_id", projetoId).order("ordem");
    if (tasksError) throw tasksError;
    if (!tasks?.length) return NextResponse.json({ error: "Este contacto não tem tarefas atribuídas neste projeto." }, { status: 400 });

    const espIds = [...new Set(tasks.map((t) => t.especialidade_id).filter(Boolean))] as string[];
    const aprovIds = [...new Set(tasks.map((t) => t.aprovacao_id).filter(Boolean))] as string[];
    const [{ data: especialidades }, { data: aprovacoes }] = await Promise.all([
      espIds.length ? admin.from("projeto_especialidades").select("id, especialidade, fase_id, contacto_externo_id").in("id", espIds) : Promise.resolve({ data: [] as any[] }),
      aprovIds.length ? admin.from("projeto_aprovacoes").select("id, nome, contacto_externo_id").in("id", aprovIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    const faseIds = [...new Set((especialidades ?? []).map((x) => x.fase_id))];
    const { data: fases } = faseIds.length
      ? await admin.from("projeto_prazos").select("id, fase").in("id", faseIds)
      : { data: [] as any[] };
    const espMap = new Map((especialidades ?? []).map((x) => [x.id, x]));
    const aprovMap = new Map((aprovacoes ?? []).map((x) => [x.id, x]));
    const faseMap = new Map((fases ?? []).map((x) => [x.id, x.fase]));

    const linhas = tasks.filter((task) => {
      const parent = task.especialidade_id ? espMap.get(task.especialidade_id) : aprovMap.get(task.aprovacao_id);
      return (parent as any)?.contacto_externo_id === contactoId || task.contacto_externo_id === contactoId;
    }).map((task) => {
      const parent = task.especialidade_id ? espMap.get(task.especialidade_id) : aprovMap.get(task.aprovacao_id);
      const parentName = task.especialidade_id ? (parent as any)?.especialidade : (parent as any)?.nome;
      const faseName = task.especialidade_id && (parent as any)?.fase_id ? faseMap.get((parent as any).fase_id) : (task.aprovacao_id ? "Aprovação do projeto" : "—");
      return { ...task, parentName: parentName || "Item do projeto", faseName: faseName || "—" };
    });

    if (linhas.length === 0) return NextResponse.json({ error: "Este contacto não tem tarefas atribuídas neste projeto." }, { status: 400 });

    if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "RESEND_API_KEY não está configurada." }, { status: 500 });
    const from = process.env.RESEND_FROM_EMAIL || "ARCOS Projetos <onboarding@resend.dev>";
    const subject = `Projeto ${projeto.codigo} • Tarefas atribuídas – ${contacto.nome}`;
    const taskRows = linhas.map((task) => `
      <tr>
        <td style="padding:10px;border-bottom:1px solid #e2e8f0"><strong>${escapeHtml(task.faseName)}</strong><br><span style="color:#64748b">${escapeHtml(task.parentName)}</span></td>
        <td style="padding:10px;border-bottom:1px solid #e2e8f0">${escapeHtml(task.nome)}</td>
        <td style="padding:10px;border-bottom:1px solid #e2e8f0">${escapeHtml(task.estado)}</td>
        <td style="padding:10px;border-bottom:1px solid #e2e8f0;white-space:nowrap">${escapeHtml(task.data_inicio || "Por definir")}</td>
        <td style="padding:10px;border-bottom:1px solid #e2e8f0;white-space:nowrap">${escapeHtml(task.data_fim || "Por definir")}</td>
      </tr>`).join("");
    const html = `<div style="font-family:Arial,sans-serif;max-width:760px;margin:auto;color:#0f172a">
      <h2>ARCOS • ${escapeHtml(projeto.codigo)} — ${escapeHtml(projeto.designacao)}</h2>
      <p>Olá ${escapeHtml(contacto.nome)},</p>
      <p>Segue o resumo atualizado das tarefas que te estão atribuídas neste projeto.</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left">
        <thead><tr style="background:#f1f5f9"><th style="padding:10px">Fase / Trabalho / Aprovação</th><th style="padding:10px">Tarefa</th><th style="padding:10px">Estado</th><th style="padding:10px">Início</th><th style="padding:10px">Fim</th></tr></thead>
        <tbody>${taskRows}</tbody>
      </table>
      ${mensagem ? `<div style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0"><h3>Mensagem do coordenador</h3><p style="white-space:pre-wrap">${escapeHtml(mensagem)}</p></div>` : ""}
      <p style="margin-top:28px;color:#64748b;font-size:12px">Mensagem enviada através do Portal Pessoal • ARCOS Projetos</p>
    </div>`;
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error: sendError } = await resend.emails.send({ from, to: [OPERATIONAL_EMAIL_RECIPIENT], subject, html });
    if (sendError) {
      console.error("Erro Resend email contacto externo:", sendError);
      return NextResponse.json({ error: "O serviço de email não conseguiu enviar a mensagem." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, enviados: 1 });
  } catch (error) {
    console.error("Erro no envio para contacto externo:", error);
    return NextResponse.json({ error: "Não foi possível preparar ou enviar o email." }, { status: 500 });
  }
}
