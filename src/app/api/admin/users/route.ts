import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODULE_KEYS = ["saude", "obra", "investimentos_br", "financas", "planos", "viagens"] as const;
const ROLES = ["administrator", "manager", "collaborator"] as const;

async function getAdministrator() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active || profile.role !== "administrator") return null;
  return { id: user.id, email: user.email ?? null };
}

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("A configuração administrativa do Supabase está incompleta.");
  return createSupabaseAdmin(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function unauthorized() {
  return NextResponse.json({ error: "Apenas um Administrador ativo pode executar esta operação." }, { status: 403 });
}


async function syncProjectTeamMember(
  admin: ReturnType<typeof getAdminClient>,
  email: string | null | undefined,
  displayName: string,
  role: (typeof ROLES)[number],
  isActive: boolean,
) {
  if (!email) throw new Error("O utilizador não tem um email associado.");

  const normalizedEmail = email.trim().toLowerCase();
  const papel = role === "collaborator" ? "tecnico" : "coordenador";
  const [{ data: byEmail, error: emailLookupError }, { data: byName, error: nameLookupError }] = await Promise.all([
    admin.from("equipa").select("id").ilike("email", normalizedEmail).limit(1).maybeSingle(),
    admin.from("equipa").select("id").ilike("nome", displayName).limit(1).maybeSingle(),
  ]);

  if (emailLookupError) throw emailLookupError;
  if (nameLookupError) throw nameLookupError;
  if (byEmail && byName && byEmail.id !== byName.id) {
    throw new Error("O email e o nome correspondem a membros diferentes da equipa.");
  }

  const existing = byEmail ?? byName;
  const values = { nome: displayName, email: normalizedEmail, papel, ativo: isActive };
  const { error } = existing
    ? await admin.from("equipa").update(values).eq("id", existing.id)
    : await admin.from("equipa").insert(values);
  if (error) throw error;
}

export async function GET() {
  const actor = await getAdministrator();
  if (!actor) return unauthorized();

  try {
    const admin = getAdminClient();
    const [{ data: profiles, error: profilesError }, { data: permissions, error: permissionsError }] = await Promise.all([
      admin.from("profiles").select("id, display_name, role, is_active, created_at").order("created_at", { ascending: true }),
      admin.from("user_module_permissions").select("user_id, module_key"),
    ]);
    if (profilesError || permissionsError) throw new Error("Não foi possível consultar os perfis.");

    const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
    const users = [];
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
      if (error) throw error;
      users.push(...data.users);
      if (data.users.length < 100) break;
    }

    return NextResponse.json({
      users: users.map((user) => {
        const profile = profileById.get(user.id);
        return {
          id: user.id,
          email: user.email ?? "",
          displayName: profile?.display_name ?? "",
          role: profile?.role ?? null,
          isActive: profile?.is_active ?? false,
          createdAt: profile?.created_at ?? user.created_at,
          emailConfirmed: Boolean(user.email_confirmed_at),
          moduleKeys: (permissions ?? []).filter((item) => item.user_id === user.id).map((item) => item.module_key),
        };
      }),
      moduleKeys: MODULE_KEYS,
    });
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar os utilizadores." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const actor = await getAdministrator();
  if (!actor) return unauthorized();

  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const role = body.role;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !displayName || !ROLES.includes(role)) {
      return NextResponse.json({ error: "Indica um email válido, nome e perfil." }, { status: 400 });
    }

    const admin = getAdminClient();
    // NEXT_PUBLIC_* values can be inlined at build time. On Vercel, prefer
    // Vercel's deployment host so an accidentally inlined localhost never
    // leaks into Supabase invitation links.
    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const isProduction = process.env.VERCEL_ENV === "production";
    const vercelHost = isProduction
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
      : process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
    const candidateUrls = isProduction
      ? [vercelHost, configuredAppUrl]
      : [configuredAppUrl, vercelHost];
    const validAppUrl = candidateUrls
      .filter((value): value is string => Boolean(value))
      .map((value) => {
        const normalized = value.startsWith("http://") || value.startsWith("https://")
          ? value
          : "https://" + value;
        try {
          const parsed = new URL(normalized);
          return parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1"
            ? parsed.origin
            : null;
        } catch {
          return null;
        }
      })
      .find((value): value is string => Boolean(value));
    const localFallback = process.env.VERCEL ? null : request.nextUrl.origin;
    const appUrl = validAppUrl || localFallback;
    if (!appUrl) {
      console.error("[admin/users] No valid public app URL available for invitation redirect.");
      return NextResponse.json({ error: "A URL pública da aplicação não está configurada." }, { status: 500 });
    }
    const redirectTo = new URL("/auth/callback?next=/auth/update-password", appUrl).toString();
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (error || !data.user) {
      const message = error?.message.toLowerCase().includes("rate limit")
        ? "O limite de envio de emails do Supabase foi excedido. Configura SMTP próprio ou aguarda antes de tentar novamente."
        : "Não foi possível enviar o convite. Confirma se o email já tem conta e tenta novamente.";
      return NextResponse.json({ error: message }, { status: 502 });
    }

    const { error: profileError } = await admin.from("profiles").insert({
      id: data.user.id,
      display_name: displayName,
      role,
      is_active: true,
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return NextResponse.json({ error: "O convite foi iniciado, mas não foi possível criar o perfil. Contacta o Administrador técnico." }, { status: 500 });
    }

    try {
      await syncProjectTeamMember(admin, data.user.email, displayName, role, true);
    } catch (syncError) {
      await admin.from("profiles").delete().eq("id", data.user.id);
      await admin.auth.admin.deleteUser(data.user.id);
      console.error("[admin/users] POST team sync failed:", syncError);
      return NextResponse.json({ error: "Não foi possível adicionar o utilizador à equipa de Projetos." }, { status: 500 });
    }

    await admin.from("audit_logs").insert({
      actor_user_id: actor.id,
      actor_email_snapshot: actor.email,
      actor_name_snapshot: "Administrador",
      action: "user_invited",
      entity_type: "user",
      entity_id: data.user.id,
      new_data: { email, display_name: displayName, role },
    });
    return NextResponse.json({ ok: true, message: "Convite enviado com sucesso." });
  } catch {
    return NextResponse.json({ error: "Não foi possível processar o convite." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const actor = await getAdministrator();
  if (!actor) return unauthorized();

  try {
    const body = await request.json();
    const userId = typeof body.userId === "string" ? body.userId : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const role = body.role;
    const isActive = body.isActive;
    const moduleKeys = body.moduleKeys;

    if (!userId || !displayName || !ROLES.includes(role) || typeof isActive !== "boolean" ||
      !Array.isArray(moduleKeys) || moduleKeys.some((key: unknown) => !MODULE_KEYS.includes(key as (typeof MODULE_KEYS)[number]))) {
      return NextResponse.json({ error: "Os dados enviados são inválidos." }, { status: 400 });
    }
    if (userId === actor.id && (role !== "administrator" || !isActive)) {
      return NextResponse.json({ error: "Não podes retirar o teu próprio acesso de Administrador." }, { status: 400 });
    }

    const admin = getAdminClient();
    const { data: current, error: currentError } = await admin.from("profiles")
      .select("id, display_name, role, is_active").eq("id", userId).maybeSingle();
    if (currentError || !current) return NextResponse.json({ error: "Utilizador não encontrado." }, { status: 404 });

    if (current.role === "administrator" && current.is_active && (role !== "administrator" || !isActive)) {
      const { count, error } = await admin.from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "administrator").eq("is_active", true);
      if (error || (count ?? 0) <= 1) {
        return NextResponse.json({ error: "Tem de existir pelo menos um Administrador ativo." }, { status: 400 });
      }
    }

    const { data: authData, error: authError } = await admin.auth.admin.getUserById(userId);
    if (authError || !authData.user?.email) throw new Error("Não foi possível obter o email do utilizador.");
    await syncProjectTeamMember(admin, authData.user.email, displayName, role, isActive);

    const { error: updateError } = await admin.from("profiles").update({
      display_name: displayName,
      role,
      is_active: isActive,
      updated_at: new Date().toISOString(),
    }).eq("id", userId);
    if (updateError) throw updateError;

    await admin.from("user_module_permissions").delete().eq("user_id", userId);
    if (role === "manager" && moduleKeys.length) {
      const { error } = await admin.from("user_module_permissions").insert(
        [...new Set(moduleKeys)].map((module_key: string) => ({ user_id: userId, module_key, granted_by: actor.id }))
      );
      if (error) throw error;
    }

    await admin.from("audit_logs").insert({
      actor_user_id: actor.id,
      actor_email_snapshot: actor.email,
      actor_name_snapshot: "Administrador",
      action: "user_profile_updated",
      entity_type: "user",
      entity_id: userId,
      old_data: current,
      new_data: { display_name: displayName, role, is_active: isActive, module_keys: role === "manager" ? moduleKeys : [] },
    });

    return NextResponse.json({ ok: true, message: "Perfil atualizado." });
  } catch (error) {
    console.error("[admin/users] PATCH failed:", error);
    return NextResponse.json({ error: "Não foi possível atualizar o perfil. Consulta os registos técnicos para identificar a causa." }, { status: 500 });
  }
}
