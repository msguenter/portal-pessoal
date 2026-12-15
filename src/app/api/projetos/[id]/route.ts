import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAuditClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("A configuração administrativa do Supabase está incompleta.");
  return createSupabaseAdmin(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "É necessário iniciar sessão para eliminar um projeto." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, display_name")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile?.is_active || !["administrator", "manager"].includes(profile.role)) {
    return NextResponse.json({ error: "Apenas Administradores e Gestores ativos podem eliminar projetos." }, { status: 403 });
  }

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Identificador do projeto inválido." }, { status: 400 });
  }

  let auditClient;
  try {
    auditClient = getAuditClient();
  } catch {
    return NextResponse.json({ error: "A auditoria não está configurada. O projeto não foi eliminado." }, { status: 500 });
  }

  const { data: project, error: projectError } = await supabase
    .from("projetos")
    .select("id, codigo, designacao, requerente_nome, coordenador")
    .eq("id", id)
    .maybeSingle();

  if (projectError) {
    return NextResponse.json({ error: "Não foi possível consultar o projeto." }, { status: 500 });
  }
  if (!project) {
    return NextResponse.json({ error: "Projeto não encontrado ou sem acesso." }, { status: 404 });
  }

  // The authenticated client performs the DELETE, so the existing database RLS
  // policy remains an independent authorization check (administrator/manager only).
  const { data: deleted, error: deleteError } = await supabase
    .from("projetos")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (deleteError) {
    console.error("[projects/delete] delete failed:", deleteError);
    return NextResponse.json({ error: "Não foi possível eliminar o projeto e os seus registos associados." }, { status: 500 });
  }
  if (!deleted) {
    return NextResponse.json({ error: "O projeto não foi eliminado. Confirma as tuas permissões e tenta novamente." }, { status: 403 });
  }

  const { error: auditError } = await auditClient.from("audit_logs").insert({
    actor_user_id: user.id,
    actor_email_snapshot: user.email ?? null,
    actor_name_snapshot: profile.display_name ?? user.email ?? "Utilizador",
    action: "project_deleted",
    entity_type: "project",
    entity_id: project.id,
    old_data: project,
    metadata: { project_code: project.codigo, project_name: project.designacao },
  });

  if (auditError) {
    console.error("[projects/delete] audit log failed after project deletion:", auditError);
    return NextResponse.json({ ok: true, auditLogged: false });
  }

  return NextResponse.json({ ok: true, auditLogged: true });
}
