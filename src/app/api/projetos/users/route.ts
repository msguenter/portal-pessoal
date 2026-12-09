import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getActor() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data: profile } = await supabase.from("profiles").select("role,is_active,display_name").eq("id", user.id).maybeSingle();
  if (!profile?.is_active || !["administrator", "manager"].includes(profile.role || "")) return null;
  return { id: user.id, email: user.email ?? null, role: profile.role, name: profile.display_name || "Utilizador" };
}

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configuração administrativa do Supabase incompleta.");
  return createSupabaseAdmin(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function GET() {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Acesso reservado a Administradores e Gestores." }, { status: 403 });
  try {
    const admin = getAdmin();
    const [{ data: profiles, error: profileError }, authUsers] = await Promise.all([
      admin.from("profiles").select("id,display_name,role,is_active,created_at").order("display_name"),
      admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);
    if (profileError || authUsers.error) throw new Error("Falha ao consultar utilizadores.");
    return NextResponse.json({ users: (profiles || []).map((p) => ({
      id: p.id, name: p.display_name || "", role: p.role, active: p.is_active,
      email: authUsers.data.users.find((u) => u.id === p.id)?.email || "",
    })) });
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar a lista de utilizadores." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const actor = await getActor();
  if (!actor) return NextResponse.json({ error: "Acesso reservado a Administradores e Gestores." }, { status: 403 });
  try {
    const body = await request.json();
    const userId = typeof body.userId === "string" ? body.userId : "";
    if (!userId || userId === actor.id) return NextResponse.json({ error: "Não é permitido eliminar a própria conta." }, { status: 400 });
    const admin = getAdmin();
    const { data: target, error: targetError } = await admin.from("profiles").select("id,display_name,role,is_active").eq("id", userId).maybeSingle();
    if (targetError || !target) return NextResponse.json({ error: "Utilizador não encontrado." }, { status: 404 });

    // Contas de Administrador são intocáveis: nem Administradores nem Gestores as podem eliminar.
    if (target.role === "administrator") return NextResponse.json({ error: "As contas de Administrador não podem ser eliminadas." }, { status: 403 });
    if (actor.role === "manager" && !["manager", "collaborator"].includes(target.role || "")) {
      return NextResponse.json({ error: "Não tens permissão para eliminar este utilizador." }, { status: 403 });
    }

    const { data: authTarget, error: authTargetError } = await admin.auth.admin.getUserById(userId);
    if (authTargetError || !authTarget.user) return NextResponse.json({ error: "Conta de autenticação não encontrada." }, { status: 404 });

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw deleteError;

    await admin.from("user_module_permissions").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("id", userId);
    if (authTarget.user.email) {
      await admin.from("equipa").update({ ativo: false }).eq("email", authTarget.user.email.toLowerCase());
    }
    await admin.from("audit_logs").insert({
      actor_user_id: actor.id, actor_email_snapshot: actor.email, actor_name_snapshot: actor.name,
      action: "user_deleted", entity_type: "user", entity_id: userId,
      old_data: { email: authTarget.user.email ?? null, display_name: target.display_name, role: target.role },
    });
    return NextResponse.json({ ok: true, message: "Utilizador eliminado." });
  } catch {
    return NextResponse.json({ error: "Não foi possível eliminar o utilizador." }, { status: 500 });
  }
}
