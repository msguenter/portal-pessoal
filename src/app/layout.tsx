import type { Metadata, Viewport } from "next";
import Link from "next/link";
import {
  LayoutGrid,
  Wallet,
  HeartPulse,
  Hammer,
  TrendingUp,
  FolderKanban,
  Target,
  ShieldCheck,
} from "lucide-react";
import AssistantChat from "@/components/AssistantChat";
import { createClient } from "@/lib/supabase/server";
import "./globals.css";

const isPreview =
  process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" ||
  process.env.VERCEL_ENV === "preview" ||
  process.env.NODE_ENV === "development";

export const metadata: Metadata = {
  title: isPreview ? "[DEV] Portal Pessoal" : "Portal Pessoal",
  description: "Gestão pessoal de saúde, obra, investimentos, projetos, finanças e planos",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

const navItems = [
  { href: "/", label: "Início", icon: LayoutGrid },
  { href: "/saude", label: "Saúde", icon: HeartPulse },
  { href: "/obra", label: "Obra", icon: Hammer },
  { href: "/investimentos-br", label: "Invest. BR", icon: TrendingUp },
  { href: "/projetos", label: "Projetos", icon: FolderKanban },
  { href: "/financas", label: "Finanças", icon: Wallet },
  { href: "/planos", label: "Planos", icon: Target },
];

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const isAuthenticated = Boolean(claims?.sub);
  const { data: currentProfile } = claims?.sub
    ? await supabase.from("profiles").select("role, is_active").eq("id", claims.sub).maybeSingle()
    : { data: null };
  const isAdministrator = Boolean(currentProfile?.is_active && currentProfile.role === "administrator");
  const visibleNavItems = isAdministrator
    ? [...navItems, { href: "/admin/users", label: "Utilizadores", icon: ShieldCheck }]
    : navItems;

  return (
    <html lang="pt-PT">
      <body className="min-h-screen bg-slate-50 text-slate-900 pb-24 md:pb-8">
        {isAuthenticated && (
          <header
            className={`sticky top-0 z-30 backdrop-blur border-b ${
              isPreview
                ? "bg-amber-50/95 border-amber-300"
                : "bg-white/90 border-slate-200"
            }`}
          >
            <div className="max-w-7xl mx-auto px-4 min-h-14 flex items-center justify-between gap-3">
              <Link
                href="/"
                className="flex items-center gap-2 font-bold text-slate-900 text-lg tracking-tight shrink-0"
              >
                <span
                  className={`w-8 h-8 rounded-lg text-white flex items-center justify-center text-sm ${
                    isPreview ? "bg-amber-600" : "bg-slate-900"
                  }`}
                >
                  PP
                </span>
                <span className="hidden sm:inline">Portal Pessoal</span>
              </Link>

              <nav className="hidden md:flex items-center gap-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full tracking-wide ${
                  isPreview ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-600"
                }`}>
                  {isPreview ? "DEV • v0.5" : "v0.5"}
                </span>
                <form action="/auth/signout" method="post">
                  <button type="submit" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100">
                    Sair
                  </button>
                </form>
              </div>
            </div>
          </header>
        )}

        <main className="max-w-7xl mx-auto px-4 py-6">{children}</main>

        {isAuthenticated && (
          <>
            <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-1 py-1.5 shadow-lg">
              <div className={`grid ${isAdministrator ? "grid-cols-8" : "grid-cols-7"} gap-0.5`}>
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="flex flex-col items-center justify-center py-1.5 rounded-xl text-slate-600 hover:text-blue-600 active:bg-slate-100 transition"
                    >
                      <Icon className="w-4 h-4 mb-0.5" />
                      <span className="text-[10px] font-medium truncate max-w-full px-0.5">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </nav>
            <AssistantChat />
          </>
        )}
      </body>
    </html>
  );
}
