import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getAdministrator() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
  if (!profile || !profile.is_active || profile.role !== "administrator") return null;
  return { id: user.id, email: user.email ?? null };
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configuração administrativa do Supabase incompleta.");
  return createSupabaseAdmin(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function POST(request: NextRequest) {
  const actor = await getAdministrator();
  if (!actor) return NextResponse.json({ error: "Apenas um Administrador ativo pode executar esta operação." }, { status: 403 });
  try {
    const body = await request.json();
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const confirmation = typeof body.confirmation === "string" ? body.confirmation : "";
    if (!userId || password.length < 12 || password.length > 128 || password !== confirmation) {
      return NextResponse.json({ error: "Indica uma palavra-passe com pelo menos 12 caracteres e confirma-a corretamente." }, { status: 400 });
    }
    const admin = getAdminClient();
    const { data: target, error: targetError } = await admin.auth.admin.getUserById(userId);
    if (targetError || !target.user) return NextResponse.json({ error: "Utilizador não encontrado." }, { status: 404 });
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
    if (updateError) return NextResponse.json({ error: "Não foi possível alterar a palavra-passe." }, { status: 400 });
    const { error: auditError } = await admin.from("audit_logs").insert({
      actor_user_id: actor.id, actor_email_snapshot: actor.email, actor_name_snapshot: "Administrador",
      action: "user_password_updated", entity_type: "user", entity_id: userId,
      new_data: { email: target.user.email ?? null, method: "admin_direct_reset" },
    });
    if (auditError) return NextResponse.json({ ok: true, warning: "A palavra-passe foi alterada, mas não foi possível registar a auditoria." });
    return NextResponse.json({ ok: true, message: "Palavra-passe alterada com sucesso." });
  } catch {
    return NextResponse.json({ error: "Não foi possível processar a alteração da palavra-passe." }, { status: 500 });
  }
}
