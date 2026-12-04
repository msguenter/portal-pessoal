import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  try {
    const authClient = await createClient();
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });

    const { data: profile } = await authClient.from("profiles")
      .select("role,is_active").eq("id", user.id).maybeSingle();
    if (!profile?.is_active || !["administrator", "manager"].includes(profile.role || "")) {
      return NextResponse.json({ error: "Sem autorização para gerir os relatórios ARCOS." }, { status: 403 });
    }

    const body = await request.json();
    const tipo = body?.tipo === "interno" ? "interno" : body?.tipo === "externo" ? "externo" : null;
    const id = typeof body?.id === "string" ? body.id : "";
    const campo = body?.campo === "enviar_mail_diario" || body?.campo === "enviar_mail_avulso" ? body.campo : null;
    const ativo = typeof body?.ativo === "boolean" ? body.ativo : null;
    if (!tipo || !id || !campo || ativo === null) {
      return NextResponse.json({ error: "Preferência inválida." }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Configuração administrativa do Supabase em falta.");
    const admin = createSupabaseAdmin(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const table = tipo === "interno" ? "equipa" : "projeto_contactos_externos";
    const { data, error } = await admin.from(table).update({ [campo]: ativo }).eq("id", id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Pessoa não encontrada." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro ao atualizar preferência de email ARCOS:", error);
    return NextResponse.json({ error: "Não foi possível guardar a preferência." }, { status: 500 });
  }
}
