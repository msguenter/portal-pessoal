'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  FolderKanban,
  Hammer,
  HeartPulse,
  LayoutGrid,
  Plane,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCircle,
  Wallet,
} from "lucide-react";

type ModuleKey =
  | "saude"
  | "obra"
  | "investimentos_br"
  | "financas"
  | "planos"
  | "viagens";

type PortalNavigationProps = {
  displayName: string;
  role: "administrator" | "manager" | "collaborator" | null;
  allowedModuleKeys: string[];
  isPreview: boolean;
};

const personalItems = [
  { key: "saude", href: "/saude", label: "Saúde", icon: HeartPulse },
  { key: "obra", href: "/obra", label: "Obra", icon: Hammer },
  {
    key: "investimentos_br",
    href: "/investimentos-br",
    label: "Investimentos BR",
    icon: TrendingUp,
  },
  { key: "financas", href: "/financas", label: "Finanças", icon: Wallet },
  { key: "planos", href: "/planos", label: "Planos", icon: Target },
  { key: "viagens", href: "/viagens", label: "Viagens", icon: Plane },
] satisfies Array<{
  key: ModuleKey;
  href: string;
  label: string;
  icon: typeof HeartPulse;
}>;

function Dropdown({
  label,
  active,
  children,
}: {
  label: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      className="group relative"
      onMouseLeave={(event) => {
        event.currentTarget.removeAttribute("open");
      }}
    >
      <summary
        className={`flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition hover:bg-slate-100 hover:text-slate-900 [&::-webkit-details-marker]:hidden ${
          active ? "bg-slate-100 text-slate-900" : "text-slate-600"
        }`}
      >
        {label}
        <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
      </summary>
      <div className="absolute left-0 top-full z-50 min-w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
        {children}
      </div>
    </details>
  );
}

export default function PortalNavigation({
  displayName,
  role,
  allowedModuleKeys,
  isPreview,
}: PortalNavigationProps) {
  const pathname = usePathname();
  const visiblePersonalItems = personalItems.filter((item) =>
    allowedModuleKeys.includes(item.key),
  );
  const canAccessProjects =
    role === "administrator" ||
    role === "manager" ||
    role === "collaborator";
  const isPersonalActive = visiblePersonalItems.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const isArcosActive =
    pathname === "/projetos" ||
    pathname.startsWith("/projetos/") ||
    pathname.startsWith("/admin/contacts");
  const isConfigurationActive = pathname.startsWith("/admin/users");
  const canManageExternalContacts = role === "administrator" || role === "manager";

  const closeDropdown = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.currentTarget.closest("details")?.removeAttribute("open");
  };

  const linkClass = (active: boolean) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${
      active
        ? "bg-slate-100 font-semibold text-slate-900"
        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
    }`;

  return (
    <header
      className="sticky top-0 z-40 border-b-2 border-slate-300 bg-[var(--portal-background)]"
    >
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2">
{role === "administrator" && (
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 font-bold tracking-tight text-slate-900"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm text-white ${
                isPreview ? "bg-amber-600" : "bg-slate-900"
              }`}
            >
              PP
            </span>
            <span className="text-base">Portal Pessoal</span>
          </Link>
        )}

        <nav
          aria-label="Navegação principal"
          className="order-3 flex w-full items-center gap-1 overflow-visible md:order-2 md:w-auto"
        >
          {(role === "manager" || role === "collaborator") ? (
            <>
              <Link
                href="/projetos"
                aria-current={pathname === "/projetos" ? "page" : undefined}
                className={linkClass(pathname === "/projetos")}
              >
                <LayoutGrid className="h-4 w-4" />
                Início
              </Link>
              <Link
                href="/projetos/gestao"
                aria-current={pathname.startsWith("/projetos/gestao") ? "page" : undefined}
                className={linkClass(pathname.startsWith("/projetos/gestao"))}
              >
                <FolderKanban className="h-4 w-4" />
                Gestão de Projetos
              </Link>
              <Link
                href="/projetos/data-quality"
                aria-current={pathname.startsWith("/projetos/data-quality") ? "page" : undefined}
                className={linkClass(pathname.startsWith("/projetos/data-quality"))}
              >
                <ShieldCheck className="h-4 w-4" />
                Data Quality
              </Link>
              {role === "manager" && (
                <Dropdown label="Usuários" active={
                  pathname.startsWith("/projetos/utilizadores") ||
                  pathname.startsWith("/admin/contacts") ||
                  pathname.startsWith("/projetos/atribuicao-responsaveis") ||
                  pathname.startsWith("/projetos/tutorial")
                }>
                  <Link href="/projetos/utilizadores" onClick={closeDropdown} className={linkClass(pathname.startsWith("/projetos/utilizadores"))}>
                    <UserCircle className="h-4 w-4" />Contas
                  </Link>
                  <Link href="/admin/contacts" onClick={closeDropdown} className={linkClass(pathname.startsWith("/admin/contacts"))}>
                    <UserCircle className="h-4 w-4" />Contatos externos
                  </Link>
                  <Link href="/projetos/atribuicao-responsaveis" onClick={closeDropdown} className={linkClass(pathname.startsWith("/projetos/atribuicao-responsaveis"))}>
                    <UserCircle className="h-4 w-4" />Atribuir responsáveis
                  </Link>
                  <Link href="/projetos?painel=equipa" onClick={closeDropdown} className={linkClass(pathname === "/projetos" && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("painel") === "equipa")}>
                    <UserCircle className="h-4 w-4" />Equipa &amp; emails
                  </Link>
                  <Link href="/projetos/tutorial" onClick={closeDropdown} className={linkClass(pathname.startsWith("/projetos/tutorial"))}>
                    <FolderKanban className="h-4 w-4" />Tutorial
                  </Link>
                </Dropdown>
              )}
            </>
          ) : (
            <>
              {role === "administrator" && (
                <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={linkClass(pathname === "/")}>
                  <LayoutGrid className="h-4 w-4" />Início
                </Link>
              )}
              {visiblePersonalItems.length > 0 && (
                <Dropdown label="Pessoal" active={isPersonalActive}>
                  {visiblePersonalItems.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    return (
                      <Link key={item.key} href={item.href} onClick={closeDropdown} aria-current={active ? "page" : undefined} className={linkClass(active)}>
                        <Icon className="h-4 w-4" />{item.label}
                      </Link>
                    );
                  })}
                </Dropdown>
              )}
              {canAccessProjects && (
                <Dropdown label="Arcos" active={isArcosActive}>
                  <Link href="/projetos" onClick={closeDropdown} aria-current={pathname === "/projetos" || pathname.startsWith("/projetos/") ? "page" : undefined} className={linkClass(pathname === "/projetos" || pathname.startsWith("/projetos/"))}>
                    <FolderKanban className="h-4 w-4" />Projetos
                  </Link>
                  {role === "administrator" && (
                    <Link href="/projetos/utilizadores" onClick={closeDropdown} aria-current={pathname.startsWith("/projetos/utilizadores") ? "page" : undefined} className={linkClass(pathname.startsWith("/projetos/utilizadores"))}>
                      <UserCircle className="h-4 w-4" />Usuários
                    </Link>
                  )}
                  {canManageExternalContacts && (
                    <Link href="/admin/contacts" onClick={closeDropdown} aria-current={pathname.startsWith("/admin/contacts") ? "page" : undefined} className={linkClass(pathname.startsWith("/admin/contacts"))}>
                      <UserCircle className="h-4 w-4" />Contatos externos
                    </Link>
                  )}
                  {(role === "administrator" || role === "manager") && (
                    <Link href="/projetos/data-quality" onClick={closeDropdown} aria-current={pathname.startsWith("/projetos/data-quality") ? "page" : undefined} className={linkClass(pathname.startsWith("/projetos/data-quality"))}>
                      <ShieldCheck className="h-4 w-4" />Data quality
                    </Link>
                  )}
                  <Link href="/projetos/tutorial" onClick={closeDropdown} aria-current={pathname.startsWith("/projetos/tutorial") ? "page" : undefined} className={linkClass(pathname.startsWith("/projetos/tutorial"))}>
                    <FolderKanban className="h-4 w-4" />Tutorial
                  </Link>
                </Dropdown>
              )}
              {(role === "administrator" || role === "manager") && (
                <Dropdown label="Configuração" active={isConfigurationActive || (role === "manager" && pathname.startsWith("/projetos/utilizadores"))}>
                  <Link href={role === "administrator" ? "/admin/users" : "/projetos/utilizadores"} onClick={closeDropdown} aria-current={role === "administrator" ? (pathname.startsWith("/admin/users") ? "page" : undefined) : (pathname.startsWith("/projetos/utilizadores") ? "page" : undefined)} className={linkClass(role === "administrator" ? pathname.startsWith("/admin/users") : pathname.startsWith("/projetos/utilizadores"))}>
                    <ShieldCheck className="h-4 w-4" />Gestão de usuários
                  </Link>
                </Dropdown>
              )}
            </>
          )}
        </nav>

        <div className="order-2 flex min-w-0 items-center gap-2 md:order-3">
          {isPreview && (
            <span className="hidden rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold tracking-wide text-white sm:inline">
              DEV
            </span>
          )}
          {role === "administrator" ? (
            <details
              className="group relative"
              onMouseLeave={(event) => {
                event.currentTarget.removeAttribute("open");
              }}
            >
              <summary className="flex max-w-48 cursor-pointer list-none items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 [&::-webkit-details-marker]:hidden">
                <UserCircle className="h-5 w-5 shrink-0 text-slate-500" />
                <span className="max-w-36 truncate" title={displayName}>{displayName}</span>
                <ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
              </summary>
              <div className="absolute right-0 top-full z-50 min-w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                <Link href="/minha-conta" className={linkClass(pathname === "/minha-conta")}>
                  Alterar palavra-passe
                </Link>
              </div>
            </details>
          ) : (
            <span className="max-w-36 truncate px-2.5 py-1.5 text-sm font-medium text-slate-700" title={displayName}>
              {displayName}
            </span>
          )}
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
            >
              Sair
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
