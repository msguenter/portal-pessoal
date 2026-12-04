import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ChevronRight,
  FolderKanban,
  Hammer,
  HeartPulse,
  Plane,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";

const allModuleKeys = [
  "saude",
  "obra",
  "investimentos_br",
  "financas",
  "planos",
  "viagens",
];

const personalModules = [
  {
    key: "saude",
    href: "/saude",
    title: "Saúde",
    description: "Peso, pressão arterial, treinos e bem-estar.",
    icon: HeartPulse,
    color: "bg-rose-50 text-rose-600 border-rose-100",
    active: true,
  },
  {
    key: "obra",
    href: "/obra",
    title: "Obra & Apartamento",
    description: "Fluxo de caixa, entradas, escritura e gastos da obra.",
    icon: Hammer,
    color: "bg-amber-50 text-amber-600 border-amber-100",
    active: true,
  },
  {
    key: "investimentos_br",
    href: "/investimentos-br",
    title: "Investimentos Brasil",
    description: "Carteira ativa, património líquido e cotas de terceiros.",
    icon: TrendingUp,
    color: "bg-emerald-50 text-emerald-600 border-emerald-100",
    active: true,
  },
  {
    key: "financas",
    href: "/financas",
    title: "Finanças",
    description: "Orçamento mensal, despesas e controlo geral.",
    icon: Wallet,
    color: "bg-sky-50 text-sky-600 border-sky-100",
    active: false,
  },
  {
    key: "planos",
    href: "/planos",
    title: "Planos",
    description: "Metas anuais, mudança e projetos pessoais.",
    icon: Target,
    color: "bg-indigo-50 text-indigo-600 border-indigo-100",
    active: false,
  },
  {
    key: "viagens",
    href: "/viagens",
    title: "Viagens",
    description: "Planeamento e organização de viagens.",
    icon: Plane,
    color: "bg-cyan-50 text-cyan-700 border-cyan-100",
    active: true,
  },
] as const;

function ModuleCard({
  href,
  title,
  description,
  icon: Icon,
  color,
  active,
  metric,
}: {
  href: string;
  title: string;
  description: string;
  icon: React.ElementType;
  color: string;
  active: boolean;
  metric?: string | null;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow-md active:scale-[0.99]"
    >
      <div className="flex min-w-0 items-center gap-4">
        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border ${color}`}>
          <Icon className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            {active && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                Ativo
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
          {metric && (
            <p className="mt-2 text-sm font-bold text-emerald-700">{metric}</p>
          )}
        </div>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 transition group-hover:text-slate-700" />
    </Link>
  );
}

export default async function HomePage() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  const [{ data: profile }, { data: authUserData }] = userId
    ? await Promise.all([
        supabase
          .from("profiles")
          .select("display_name, role, is_active")
          .eq("id", userId)
          .maybeSingle(),
        supabase.auth.getUser(),
      ])
    : [{ data: null }, { data: { user: null } }];

  const { data: permissionRows } =
    userId && profile?.role === "manager"
      ? await supabase
          .from("user_module_permissions")
          .select("module_key")
          .eq("user_id", userId)
      : { data: [] };

  const role = profile?.is_active ? profile.role : null;
  const allowedModuleKeys =
    role === "administrator"
      ? allModuleKeys
      : role === "manager"
        ? (permissionRows ?? []).map((permission) => permission.module_key)
        : [];

  if (role === "collaborator" || (role === "manager" && allowedModuleKeys.length === 0)) {
    redirect("/projetos");
  }

  const personalVisibleModules = personalModules.filter((module) =>
    allowedModuleKeys.includes(module.key),
  );

  // O resumo financeiro só é consultado para utilizadores com acesso ao módulo.
  let liquidoProprioBRL: number | null = null;
  if (allowedModuleKeys.includes("investimentos_br")) {
    const [{ data: ativos }, { data: terceiros }] = await Promise.all([
      supabase.from("investimentos_br_ativos").select("indice, valor_atual"),
      supabase.from("investimentos_br_terceiros").select("quantidade_cotas, valor_cota_atual"),
    ]);
    if (ativos && terceiros) {
      const totalBruto = ativos.reduce((sum, ativo) => sum + Number(ativo.valor_atual || 0), 0);
      const totalTerceiros = terceiros.reduce(
        (sum, terceiro) => sum + Number(terceiro.quantidade_cotas || 0) * Number(terceiro.valor_cota_atual || 0),
        0,
      );
      liquidoProprioBRL = totalBruto - totalTerceiros;
    }
  }
  // O Saldo Projetado usa a mesma regra do módulo Obra:
  // todas as entradas (executadas + previstas) menos todas as saídas.
  let saldoProjetadoObra: number | null = null;
  if (allowedModuleKeys.includes("obra")) {
    const { data: movimentosObra } = await supabase
      .from("obra_fluxo_caixa")
      .select("tipo, valor");
    if (movimentosObra) {
      saldoProjetadoObra = movimentosObra.reduce(
        (saldo, movimento) =>
          saldo +
          (movimento.tipo === "entrada" ? 1 : -1) *
            Number(movimento.valor || 0),
        0,
      );
    }
  }

  const canViewArcos =
    role === "administrator" ||
    role === "manager" ||
    role === "collaborator";

  const metadataName =
    authUserData?.user?.user_metadata?.full_name ??
    authUserData?.user?.user_metadata?.name;
  const emailName = authUserData?.user?.email?.split("@")[0];
  const displayName =
    profile?.display_name?.trim() ||
    (typeof metadataName === "string" ? metadataName : null) ||
    emailName ||
    "Bem-vindo";

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Olá, {displayName}
        </h1>
        <p className="text-sm text-slate-500">
          Aqui tens um resumo das tuas áreas e acesso rápido aos respetivos módulos.
        </p>
      </section>

      {personalVisibleModules.length > 0 && (
        <section aria-labelledby="personal-heading" className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <h2 id="personal-heading" className="text-lg font-bold text-slate-900">
                Pessoal
              </h2>
              <p className="text-xs text-slate-500">
                Os teus módulos e informações pessoais.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {personalVisibleModules.map((module) => (
              <ModuleCard
                key={module.key}
                href={module.href}
                title={module.title}
                description={module.description}
                icon={module.icon}
                color={module.color}
                active={module.active}
                metric={
                  module.key === "investimentos_br" && liquidoProprioBRL !== null
                    ? `Líquido Próprio: ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(liquidoProprioBRL)}`
                    : module.key === "obra" && saldoProjetadoObra !== null
                      ? `Saldo Projetado: ${new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(saldoProjetadoObra)}`
                      : undefined
                }
              />
            ))}
          </div>
        </section>
      )}

      {canViewArcos && (
        <section aria-labelledby="arcos-heading" className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <FolderKanban className="h-5 w-5" />
            </div>
            <div>
              <h2 id="arcos-heading" className="text-lg font-bold text-slate-900">
                Arcos
              </h2>
              <p className="text-xs text-slate-500">
                Gestão e acompanhamento da atividade profissional.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <ModuleCard
              href="/projetos"
              title="Projetos"
              description="Projetos, equipas, fases, prazos e acompanhamento."
              icon={FolderKanban}
              color="bg-blue-50 text-blue-600 border-blue-100"
              active
            />
          </div>
        </section>
      )}

      {personalVisibleModules.length === 0 && !canViewArcos && (
        <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          Ainda não tens módulos disponíveis. Contacta o administrador do portal.
        </p>
      )}
    </div>
  );
}
