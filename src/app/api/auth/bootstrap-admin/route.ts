import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INITIAL_ADMIN_EMAIL = "matiasguenter@gmail.com";

function matchesSecret(provided: string | null, expected: string) {
  if (!provided) return false;
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export async function POST(request: NextRequest) {
  const expectedSecret = process.env.INITIAL_ADMIN_SETUP_SECRET;
  const serviceRoleKey =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!expectedSecret || !serviceRoleKey || !supabaseUrl) {
    return NextResponse.json(
      { error: "O processo inicial de configuração não está preparado no servidor." },
      { status: 503 }
    );
  }

  if (expectedSecret.length < 32 || !matchesSecret(
    request.headers.get("x-initial-admin-secret"),
    expectedSecret
  )) {
    return NextResponse.json({ error: "Pedido não autorizado." }, { status: 401 });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const [{ data: profiles, error: profilesError }, { data: userList, error: usersError }] =
      await Promise.all([
        admin.from("profiles").select("id").limit(1),
        admin.auth.admin.listUsers({ page: 1, perPage: 1 }),
      ]);

    if (profilesError || usersError) {
      return NextResponse.json(
        { error: "Não foi possível validar o estado inicial da conta." },
        { status: 500 }
      );
    }

    if ((profiles ?? []).length > 0 || (userList?.users ?? []).length > 0) {
      return NextResponse.json(
        { error: "A configuração inicial já foi utilizada ou existem contas no projeto." },
        { status: 409 }
      );
    }

    const redirectTo = new URL(
      "/auth/callback?next=/auth/update-password",
      request.nextUrl.origin
    ).toString();

    const { data: inviteData, error: inviteError } =
      await admin.auth.admin.inviteUserByEmail(INITIAL_ADMIN_EMAIL, { redirectTo });

    if (inviteError || !inviteData.user) {
      return NextResponse.json(
        { error: "Não foi possível enviar o convite inicial." },
        { status: 502 }
      );
    }

    const { error: profileInsertError } = await admin.from("profiles").insert({
      id: inviteData.user.id,
      display_name: "Administrador",
      role: "administrator",
      is_active: true,
    });

    if (profileInsertError) {
      await admin.auth.admin.deleteUser(inviteData.user.id);
      return NextResponse.json(
        { error: "O convite não pôde ser associado ao perfil inicial. Contacta o suporte." },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_user_id: null,
      actor_email_snapshot: null,
      actor_name_snapshot: "Bootstrap inicial",
      action: "initial_admin_invited",
      entity_type: "user",
      entity_id: inviteData.user.id,
      new_data: { email: INITIAL_ADMIN_EMAIL, role: "administrator" },
      metadata: { source: "one_time_initial_setup" },
    });

    return NextResponse.json({
      ok: true,
      message: "Convite enviado. Verifica a caixa de entrada do endereço de Administrador.",
    });
  } catch {
    return NextResponse.json(
      { error: "Ocorreu um erro ao preparar o convite inicial." },
      { status: 500 }
    );
  }
}
