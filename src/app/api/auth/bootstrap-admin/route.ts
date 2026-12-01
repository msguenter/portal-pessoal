import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INITIAL_ADMIN_EMAIL = "matiasguenter@gmail.com";
const SETUP_FLAG = "initial_admin_password_setup_completed";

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

  if (
    expectedSecret.length < 32 ||
    !matchesSecret(request.headers.get("x-initial-admin-secret"), expectedSecret)
  ) {
    return NextResponse.json({ error: "Pedido não autorizado." }, { status: 401 });
  }

  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403 });
  }

  let body: { password?: unknown; confirmPassword?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword =
    typeof body.confirmPassword === "string" ? body.confirmPassword : "";

  if (password.length < 12 || password.length > 128) {
    return NextResponse.json(
      { error: "A palavra-passe deve ter entre 12 e 128 caracteres." },
      { status: 400 }
    );
  }
  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: "As palavras-passe não coincidem." },
      { status: 400 }
    );
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: userList, error: usersError } =
      await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });

    if (usersError) {
      return NextResponse.json(
        { error: "Não foi possível validar a conta inicial." },
        { status: 500 }
      );
    }

    const initialAdmin = userList.users.find(
      (user) => user.email?.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()
    );

    if (!initialAdmin) {
      return NextResponse.json(
        { error: "A conta inicial de Administrador ainda não existe." },
        { status: 404 }
      );
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", initialAdmin.id)
      .maybeSingle();

    if (profileError || !profile || profile.role !== "administrator" || !profile.is_active) {
      return NextResponse.json(
        { error: "A conta indicada não tem um perfil de Administrador ativo." },
        { status: 403 }
      );
    }

    if (initialAdmin.app_metadata?.[SETUP_FLAG] === true) {
      return NextResponse.json(
        { error: "A palavra-passe inicial já foi definida. Usa o início de sessão normal." },
        { status: 409 }
      );
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(initialAdmin.id, {
      password,
      app_metadata: {
        ...initialAdmin.app_metadata,
        [SETUP_FLAG]: true,
      },
    });

    if (updateError) {
      return NextResponse.json(
        { error: "Não foi possível definir a palavra-passe. Tenta novamente." },
        { status: 502 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_user_id: initialAdmin.id,
      actor_email_snapshot: INITIAL_ADMIN_EMAIL,
      actor_name_snapshot: "Configuração inicial",
      action: "initial_admin_password_set",
      entity_type: "user",
      entity_id: initialAdmin.id,
      metadata: { source: "one_time_initial_setup" },
    });

    return NextResponse.json({
      ok: true,
      message: "Palavra-passe definida. Já podes iniciar sessão no Portal Pessoal.",
    });
  } catch {
    return NextResponse.json(
      { error: "Ocorreu um erro ao definir a palavra-passe inicial." },
      { status: 500 }
    );
  }
}
