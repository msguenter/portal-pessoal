import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const publicPaths = [
  "/login",
  "/auth/callback",
  "/auth/forgot-password",
  "/auth/update-password",
  "/setup/initial-admin",
];

function isPublicPath(pathname: string) {
  return publicPaths.some((path) => pathname === path || pathname.startsWith(path + "/"));
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return NextResponse.json(
      { error: "A autenticação ainda não está configurada no servidor." },
      { status: 503 }
    );
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    const claims = claimsData?.claims;

  const pathname = request.nextUrl.pathname;
  const publicPath = isPublicPath(pathname);

  if (claimsError || !claims?.sub) {
    if (publicPath) return response;

    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(redirectUrl);
  }

  if (publicPath) return response;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", claims.sub)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.search = "";
    redirectUrl.searchParams.set("error", "account_unavailable");
    return NextResponse.redirect(redirectUrl);
  }

  // Gestores e colaboradores só podem navegar no módulo Projetos.
  // A gestão de contactos externos é uma ferramenta do fluxo de Projetos,
  // disponível apenas ao Gestor; o logout mantém-se sempre acessível.
  const isProjectPath =
    pathname === "/projetos" || pathname.startsWith("/projetos/");
  const isExternalContactsPath =
    profile.role === "manager" &&
    (pathname === "/admin/contacts" || pathname.startsWith("/admin/contacts/"));
  const isLogoutPath = pathname === "/auth/signout";
  const isRestrictedProjectAdminPath =
    profile.role === "collaborator" &&
    (pathname === "/projetos/utilizadores" ||
      pathname.startsWith("/projetos/utilizadores/") ||
      pathname === "/projetos/data-quality" ||
      pathname.startsWith("/projetos/data-quality/"));

  if (
    (profile.role === "manager" || profile.role === "collaborator") &&
    !isProjectPath &&
    !isExternalContactsPath &&
    !isLogoutPath &&
    !isRestrictedProjectAdminPath
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/projetos";
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  if (isRestrictedProjectAdminPath) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/projetos";
    redirectUrl.search = "";
    return NextResponse.redirect(redirectUrl);
  }

  return response;
}
