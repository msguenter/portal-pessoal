import type { Metadata, Viewport } from "next";
import { createClient } from "@/lib/supabase/server";
import PortalNavigation from "@/components/PortalNavigation";
import AssistantChat from "@/components/AssistantChat";
import "./globals.css";

const isPreview =
  process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" ||
  process.env.VERCEL_ENV === "preview" ||
  process.env.NODE_ENV === "development";

const allModuleKeys = [
  "saude",
  "obra",
  "investimentos_br",
  "financas",
  "planos",
  "viagens",
];

export const metadata: Metadata = {
  title: isPreview ? "[DEV] Portal Pessoal" : "Portal Pessoal",
  description: "Gestão pessoal de saúde, obra, investimentos, projetos, finanças e planos",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const isAuthenticated = Boolean(claims?.sub);

  const [{ data: currentProfile }, { data: authUserData }] = claims?.sub
    ? await Promise.all([
        supabase
          .from("profiles")
          .select("display_name, role, is_active")
          .eq("id", claims.sub)
          .maybeSingle(),
        supabase.auth.getUser(),
      ])
    : [{ data: null }, { data: { user: null } }];

  const { data: modulePermissionRows } =
    claims?.sub && currentProfile?.role === "manager"
      ? await supabase
          .from("user_module_permissions")
          .select("module_key")
          .eq("user_id", claims.sub)
      : { data: [] };

  const role = currentProfile?.is_active ? currentProfile.role : null;
  const allowedModuleKeys =
    role === "administrator"
      ? allModuleKeys
      : role === "manager"
        ? (modulePermissionRows ?? []).map((permission) => permission.module_key)
        : [];

  const metadataName =
    authUserData?.user?.user_metadata?.full_name ??
    authUserData?.user?.user_metadata?.name;
  const emailName = authUserData?.user?.email?.split("@")[0];
  const displayName =
    currentProfile?.display_name?.trim() ||
    (typeof metadataName === "string" ? metadataName : null) ||
    emailName ||
    "Utilizador";

  const showAuthenticatedApp = isAuthenticated && Boolean(role);

  return (
    <html lang="pt-PT">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        {showAuthenticatedApp && (
          <PortalNavigation
            displayName={displayName}
            role={role}
            allowedModuleKeys={allowedModuleKeys}
            isPreview={isPreview}
          />
        )}

        <main className="max-w-7xl mx-auto px-4 py-6">{children}</main>

        {showAuthenticatedApp && <AssistantChat />}
      </body>
    </html>
  );
}
