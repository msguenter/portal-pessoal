'use client';

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, Check, CircleAlert,
  CreditCard, FileSpreadsheet, LoaderCircle, Plus, RefreshCw, TrendingDown,
  TrendingUp, Upload, Wallet,
} from "lucide-react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";

type Category = { id: string; nome_categoria: string; nome_subcategoria: string; tipo_categoria: string; limite_mensal: number; ativa: boolean };
type Account = { id: string; nome: string; tipo: string; ativo: boolean };
type Movement = {
  id: string; data: string; descricao: string; valor: number; tipo_movimento: string;
  categoria_id: string | null; conta_id: string | null;
  categoria?: { nome_categoria: string; nome_subcategoria: string; tipo_categoria: string } | null;
  conta?: { nome: string } | null;
};
type Rule = { padrao: string; categoria_id: string; prioridade: number };
type PreviewRow = {
  key: number; data: string; dataValor: string | null; descricao: string; valor: number;
  tipo: string; categoriaId: string | null; contaId: string; duplicate: boolean; dedupeKey: string;
};

const supabase = createClient();
const money = (value: number) => new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(value);
const normalize = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const dateLabel = (value: string) => new Intl.DateTimeFormat("pt-PT").format(new Date(`${value}T12:00:00`));

function parseAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value === null || value === undefined || value === "") return null;
  let raw = String(value).replace(/[€\s]/g, "").trim();
  if (raw.includes(",") && raw.includes(".")) raw = raw.replace(/\./g, "").replace(",", ".");
  else if (raw.includes(",")) raw = raw.replace(",", ".");
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  if (typeof value === "number") {
    const parts = XLSX.SSF.parse_date_code(value);
    if (parts?.y && parts?.m && parts?.d) return `${parts.y}-${String(parts.m).padStart(2, "0")}-${String(parts.d).padStart(2, "0")}`;
  }
  const raw = String(value ?? "").trim();
  const pt = raw.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})/);
  if (pt) return `${pt[3]}-${pt[2].padStart(2, "0")}-${pt[1].padStart(2, "0")}`;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
}

function categoryTypeForMovement(amount: number, flow: string, category?: Category, description = "") {
  const type = category?.tipo_categoria;
  if (!category && /^(trf|transfer)|mb way|liq parcial dep prazo/.test(normalize(description))) return "por_classificar";
  if (type === "transferencia") return "transferencia";
  if (type === "investimento") return "investimento";
  if (normalize(category?.nome_subcategoria).includes("reembolso") || normalize(description).includes("reembolso")) return "reembolso";
  if (type === "rendimento_monetario" || type === "beneficio") return "rendimento";
  if (type === "despesa_orcamentada" || type === "despesa_eventual") return "despesa";
  if (normalize(flow).includes("controle")) return "ignorar";
  if (normalize(flow).includes("saida") || amount < 0) return "despesa";
  if (normalize(flow).includes("entrada") || amount > 0) return "rendimento";
  return "despesa";
}

async function fingerprint(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function movementTypeForCategory(category?: Category | null) {
  if (!category) return "por_classificar";
  if (category.tipo_categoria === "transferencia") return "transferencia";
  if (category.tipo_categoria === "investimento") return "investimento";
  if (normalize(category.nome_subcategoria).includes("reembolso")) return "reembolso";
  if (category.tipo_categoria === "rendimento_monetario" || category.tipo_categoria === "beneficio") return "rendimento";
  return "despesa";
}

function categoryMatchesType(category: Category, movementType: string) {
  if (movementType === "rendimento") return ["rendimento_monetario", "beneficio"].includes(category.tipo_categoria);
  if (movementType === "transferencia") return category.tipo_categoria === "transferencia";
  if (movementType === "investimento") return category.tipo_categoria === "investimento";
  return ["despesa_orcamentada", "despesa_eventual"].includes(category.tipo_categoria);
}

export default function FinancasManager() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [monthlyBudgets, setMonthlyBudgets] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"overview" | "movements" | "import">("overview");
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  const [formType, setFormType] = useState("despesa");
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formDescription, setFormDescription] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formAccount, setFormAccount] = useState("");
  const [formDestination, setFormDestination] = useState("");
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountType, setNewAccountType] = useState("conta_bancaria");
  const [defaultImportAccount, setDefaultImportAccount] = useState("");
  const [fileName, setFileName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);

  async function loadData() {
    setLoading(true);
    setError("");
    const [cats, accts, moves, savedRules, monthBudgets] = await Promise.all([
      supabase.from("financas_categorias").select("*").eq("ativa", true).order("nome_categoria").order("nome_subcategoria"),
      supabase.from("financas_contas").select("*").eq("ativo", true).order("nome"),
      supabase.from("financas_movimentos").select("*, categoria:financas_categorias(nome_categoria,nome_subcategoria,tipo_categoria), conta:financas_contas(nome)").order("data", { ascending: false }).limit(5000),
      supabase.from("financas_regras_classificacao").select("padrao,categoria_id,prioridade").eq("ativa", true).order("prioridade"),
      supabase.from("financas_orcamentos").select("categoria_id,valor_limite").eq("mes", `${month}-01`),
    ]);
    const firstError = cats.error || accts.error || moves.error || savedRules.error || monthBudgets.error;
    if (firstError) setError(firstError.message);
    setCategories((cats.data ?? []) as Category[]);
    setAccounts((accts.data ?? []) as Account[]);
    setMovements((moves.data ?? []) as Movement[]);
    setRules((savedRules.data ?? []) as Rule[]);
    setMonthlyBudgets(Object.fromEntries((monthBudgets.data ?? []).map((item) => [item.categoria_id, Number(item.valor_limite)])));
    setLoading(false);
  }

  useEffect(() => { void loadData(); }, [month]);
  useEffect(() => {
    if (!formCategory) {
      const first = formType === "rendimento"
        ? categories.find((category) => category.nome_subcategoria === "Salário") ?? categories.find((category) => categoryMatchesType(category, formType))
        : categories.find((category) => categoryMatchesType(category, formType));
      if (first) setFormCategory(first.id);
    }
  }, [categories, formType, formCategory]);

  const selectedMonth = useMemo(() => movements.filter((item) => item.data.startsWith(month)), [movements, month]);
  const totals = useMemo(() => {
    let salary = 0, benefits = 0, expenses = 0, refunds = 0;
    for (const item of selectedMonth) {
      if (item.tipo_movimento === "rendimento") {
        if (item.categoria?.tipo_categoria === "beneficio") benefits += Number(item.valor);
        else if (item.categoria?.tipo_categoria === "rendimento_monetario") salary += Number(item.valor);
      }
      if (item.tipo_movimento === "despesa") expenses += Number(item.valor);
      if (item.tipo_movimento === "reembolso") refunds += Number(item.valor);
    }
    return { salary, benefits, income: salary + benefits, expenses: Math.max(0, expenses - refunds), result: salary + benefits - expenses + refunds };
  }, [selectedMonth]);

  const budgets = useMemo(() => categories.filter((item) => item.tipo_categoria === "despesa_orcamentada" && item.nome_subcategoria === item.nome_categoria && Number(item.limite_mensal) > 0)
    .map((category) => {
      const spent = selectedMonth.reduce((sum, item) => {
        if (item.categoria?.nome_categoria !== category.nome_categoria) return sum;
        if (item.tipo_movimento === "despesa") return sum + Number(item.valor);
        if (item.tipo_movimento === "reembolso") return sum - Number(item.valor);
        return sum;
      }, 0);
      return { ...category, spent: Math.max(0, spent), limit: Number(monthlyBudgets[category.id] ?? category.limite_mensal) };
    }).sort((a, b) => (b.limit ? b.spent / b.limit : 0) - (a.limit ? a.spent / a.limit : 0)), [categories, selectedMonth, monthlyBudgets]);

  const availableCategories = categories.filter((category) => categoryMatchesType(category, formType));

  async function addMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    const amount = parseAmount(formAmount);
    if (!formDescription.trim() || !amount || amount <= 0 || !formCategory) {
      setError("Preenche a descrição, um valor positivo e a categoria."); setSaving(false); return;
    }
    if (formType === "transferencia" && (!formAccount || !formDestination || formAccount === formDestination)) {
      setError("Para uma transferência, seleciona contas de origem e destino diferentes."); setSaving(false); return;
    }
    const { data: user } = await supabase.auth.getUser();
    const { error: insertError } = await supabase.from("financas_movimentos").insert({
      data: formDate, descricao: formDescription.trim(), valor: amount, tipo_movimento: formType,
      categoria_id: formCategory, conta_id: formAccount || null,
      conta_destino_id: formType === "transferencia" ? formDestination : null,
      origem: "manual", created_by: user.user?.id ?? null,
    });
    if (insertError) setError(insertError.message);
    else { setMessage("Movimento registado."); setFormDescription(""); setFormAmount(""); await loadData(); }
    setSaving(false);
  }

  async function updateMovementCategory(movementId: string, categoryId: string) {
    const category = categories.find((item) => item.id === categoryId);
    const { error: updateError } = await supabase.from("financas_movimentos")
      .update({ categoria_id: categoryId || null, tipo_movimento: movementTypeForCategory(category) })
      .eq("id", movementId);
    if (updateError) setError(updateError.message);
    else await loadData();
  }

  async function saveMonthlyBudget(categoryId: string, value: string) {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0) return;
    const { error: saveError } = await supabase.from("financas_orcamentos").upsert(
      { categoria_id: categoryId, mes: `${month}-01`, valor_limite: amount },
      { onConflict: "categoria_id,mes" },
    );
    if (saveError) setError(saveError.message);
    else {
      setMonthlyBudgets((current) => ({ ...current, [categoryId]: amount }));
      setMessage("Limite mensal atualizado.");
    }
  }

  async function addAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newAccountName.trim()) return;
    setSaving(true);
    const { data, error: insertError } = await supabase.from("financas_contas")
      .insert({ nome: newAccountName.trim(), tipo: newAccountType }).select("*").single();
    if (insertError) setError(insertError.message);
    else {
      setAccounts((current) => [...current, data as Account].sort((a, b) => a.nome.localeCompare(b.nome)));
      setFormAccount(data.id); setDefaultImportAccount(data.id); setNewAccountName(""); setMessage("Conta ou cartão adicionado.");
    }
    setSaving(false);
  }

  async function checkDuplicates(rows: PreviewRow[]) {
    const byAccount = new Map<string, string[]>();
    for (const row of rows) if (row.contaId) byAccount.set(row.contaId, [...(byAccount.get(row.contaId) ?? []), row.dedupeKey]);
    const existing = new Set<string>();
    for (const [accountId, keys] of byAccount) {
      for (let index = 0; index < keys.length; index += 400) {
        const { data } = await supabase.from("financas_movimentos").select("chave_deduplicacao")
          .eq("conta_id", accountId).in("chave_deduplicacao", keys.slice(index, index + 400));
        for (const row of data ?? []) if (row.chave_deduplicacao) existing.add(row.chave_deduplicacao);
      }
    }
    return rows.map((row) => ({ ...row, duplicate: existing.has(row.dedupeKey) }));
  }

  async function handleFile(file?: File, sheetOverride?: string) {
    const fileToRead = file ?? selectedFile;
    if (!fileToRead) return;
    if (file) { setSelectedFile(file); setFileName(file.name); }
    setError(""); setMessage(""); setPreviewRows([]);
    try {
      const workbook = XLSX.read(await fileToRead.arrayBuffer(), { type: "array", cellDates: true });
      setSheetNames(workbook.SheetNames);
      const defaultSheet = workbook.SheetNames.includes("ContaCorrente") ? "ContaCorrente" : workbook.SheetNames[0];
      const sheetName = sheetOverride || defaultSheet;
      setSelectedSheet(sheetName);
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null, raw: true });
      if (!rows.length) throw new Error("Não encontrei movimentos na primeira folha do ficheiro.");
      const get = (row: Record<string, unknown>, names: string[]) => Object.entries(row).find(([key]) => names.includes(normalize(key)))?.[1] ?? null;
      const parsed: PreviewRow[] = [];
      const hasAccountColumn = Object.keys(rows[0] ?? {}).some((key) => ["conta", "account", "cartao", "cartão"].includes(normalize(key)));
      const occurrences = new Map<string, number>();
      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index];
        const date = parseDate(get(row, ["data lanc.", "data lanc", "data", "date", "transaction date", "data movimento"]));
        const valueDate = parseDate(get(row, ["data valor", "value date"]));
        const description = String(get(row, ["descricao", "descrição", "description", "detalhe", "memo", "movimento"]) ?? "").trim();
        const signedCell = parseAmount(get(row, ["valor com sinal", "amount", "montante"]));
        const plainCell = parseAmount(get(row, ["valor extrato", "valor", "value"]));
        const debitCell = parseAmount(get(row, ["debit", "debito", "débito"]));
        const creditCell = parseAmount(get(row, ["credit", "credito", "crédito"]));
        const signedValue = signedCell ?? (plainCell !== null && plainCell !== 0 ? plainCell : null)
          ?? (debitCell !== null && debitCell !== 0 ? -Math.abs(debitCell) : null)
          ?? (creditCell !== null && creditCell !== 0 ? Math.abs(creditCell) : null);
        if (!date || !description || signedValue === null || normalize(description).includes("saldo anterior")) continue;
        const categoryName = String(get(row, ["sub-categoria", "subcategoria", "categoria", "category"]) ?? "").trim();
        const category = categories.find((item) => normalize(item.nome_subcategoria) === normalize(categoryName))
          ?? categories.find((item) => normalize(item.nome_categoria) === normalize(categoryName) && item.nome_subcategoria === item.nome_categoria);
        const flow = String(get(row, ["fluxo", "tipo", "type"]) ?? "");
        const fileAccount = String(get(row, ["conta", "account", "cartao", "cartão"]) ?? "").trim();
        if (hasAccountColumn && !fileAccount) continue;
        const matchedAccount = accounts.find((item) => normalize(item.nome) === normalize(fileAccount));
        if (defaultImportAccount && matchedAccount && matchedAccount.id !== defaultImportAccount) continue;
        const accountId = matchedAccount?.id || defaultImportAccount;
        const accountKind = matchedAccount?.tipo ?? accounts.find((item) => item.id === accountId)?.tipo;
        let type = categoryTypeForMovement(signedValue, flow, category, description);
        if (!category && (accountKind === "cartao_credito" || accountKind === "cartao_refeicao") && type === "rendimento") type = "despesa";
        if (type === "ignorar") continue;
        const rule = rules.find((item) => normalize(description).includes(normalize(item.padrao)));
        const base = [date, Math.abs(signedValue).toFixed(2), normalize(description)].join("|");
        const occurrence = occurrences.get(base) ?? 0; occurrences.set(base, occurrence + 1);
        parsed.push({
          key: index, data: date, dataValor: valueDate, descricao: description, valor: Math.abs(signedValue),
          tipo: type, categoriaId: category?.id || rule?.categoria_id || null, contaId: accountId,
          duplicate: false, dedupeKey: await fingerprint(`${base}|${occurrence}`),
        });
      }
      if (!parsed.length) throw new Error("Não encontrei linhas válidas. Confirma se o ficheiro tem data, descrição e valor.");
      if (parsed.some((row) => !row.contaId)) throw new Error("Não foi possível identificar a conta de algumas linhas. Seleciona uma conta/cartão antes de importar.");
      const reviewed = await checkDuplicates(parsed);
      setPreviewRows(reviewed);
      setMessage(`${reviewed.length} movimentos preparados para revisão, a partir da folha “${sheetName}”.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Não foi possível ler o ficheiro.");
    }
  }

  async function importMovements() {
    setImporting(true); setError(""); setMessage("");
    let batchId: string | null = null;
    try {
      const valid = previewRows.filter((row) => !row.duplicate && row.contaId);
      const duplicateCount = previewRows.filter((row) => row.duplicate).length;
      if (!valid.length) throw new Error("Não há movimentos novos para importar.");
      const { data: user } = await supabase.auth.getUser();
      const { data: batch, error: batchError } = await supabase.from("financas_importacoes").insert({
        nome_ficheiro: fileName, conta_id: defaultImportAccount || valid[0].contaId,
        estado: "em_processamento", linhas_total: previewRows.length, linhas_duplicadas: duplicateCount,
        linhas_ignoradas: 0,
      }).select("id").single();
      if (batchError) throw batchError;
      batchId = batch.id;
      const payload = valid.map((row) => ({
        data: row.data, data_valor: row.dataValor, descricao: row.descricao, valor: row.valor,
        tipo_movimento: row.tipo, categoria_id: row.categoriaId, conta_id: row.contaId,
        origem: "importacao", importacao_id: batch.id, chave_deduplicacao: row.dedupeKey,
        created_by: user.user?.id ?? null,
      }));
      const { error: insertError } = await supabase.from("financas_movimentos").insert(payload);
      if (insertError) throw insertError;
      const { error: updateError } = await supabase.from("financas_importacoes")
        .update({ estado: "concluida", linhas_importadas: valid.length }).eq("id", batch.id);
      if (updateError) throw updateError;
      setMessage(`Importação concluída: ${valid.length} movimentos novos; ${duplicateCount} duplicados ignorados.`);
      setPreviewRows([]); setFileName(""); await loadData();
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : "A importação falhou.";
      setError(detail);
      if (batchId) await supabase.from("financas_importacoes").update({ estado: "erro", erro: detail }).eq("id", batchId);
    } finally { setImporting(false); }
  }

  const tabs = [{ id: "overview", label: "Visão geral" }, { id: "movements", label: "Movimentos" }, { id: "import", label: "Importar ficheiro" }] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Módulos Pessoais</p><h1 className="text-3xl font-bold tracking-tight text-slate-900">Gestão Financeira Familiar</h1><p className="mt-1 max-w-2xl text-sm text-slate-500">Quanto entrou em casa, quanto gastámos e como distribuímos as despesas.</p></div>
        <div className="flex items-center gap-2"><label htmlFor="finance-month" className="text-sm font-medium text-slate-600">Mês</label><input id="finance-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm" /><button type="button" onClick={() => void loadData()} className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50" title="Atualizar"><RefreshCw className="h-4 w-4" /></button></div>
      </div>
      {(error || message) && <div className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <Check className="mt-0.5 h-4 w-4 shrink-0" />}<span>{error || message}</span></div>}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">{tabs.map((item) => <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${tab === item.id ? "border-emerald-600 text-emerald-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{item.label}</button>)}</div>
      {loading ? <div className="flex items-center gap-2 py-16 text-sm text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" />A carregar dados financeiros…</div> : <>
        {tab === "overview" && <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard title="Rendimento monetário" value={money(totals.salary)} detail="Salários e outros rendimentos em dinheiro" icon={<Banknote className="h-5 w-5" />} />
            <SummaryCard title="Cartão refeição e benefícios" value={money(totals.benefits)} detail="Componente da remuneração da esposa" icon={<CreditCard className="h-5 w-5" />} />
            <SummaryCard title="Despesas reais" value={money(totals.expenses)} detail="Orçamentadas e eventuais, líquidas de reembolsos" icon={<TrendingDown className="h-5 w-5" />} />
            <SummaryCard title="Resultado familiar" value={money(totals.result)} detail="Rendimentos + benefícios − despesas" icon={<TrendingUp className="h-5 w-5" />} positive={totals.result >= 0} />
          </div>
          <p className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">Transferências entre contas e investimentos ficam registados no histórico, mas não entram no total de despesas. O carregamento do cartão refeição conta como benefício; as compras com esse cartão contam como despesas.</p>
          <div className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold text-slate-900">Orçamento por categoria</h2><p className="text-sm text-slate-500">Despesas do mês face aos limites mensais.</p></div><Wallet className="h-5 w-5 text-slate-400" /></div>
              {budgets.length ? <div className="space-y-4">{budgets.map((item) => { const ratio = item.limit > 0 ? item.spent / item.limit : 0; return <div key={item.id}><div className="mb-1.5 flex items-center justify-between gap-3 text-sm"><span className="font-medium text-slate-700">{item.nome_categoria}</span><div className="flex items-center gap-1.5"><span className={ratio > 1 ? "font-semibold text-red-700" : "text-slate-500"}>{money(item.spent)} /</span><input key={`${item.id}-${month}`} type="number" min="0" step="0.01" defaultValue={item.limit} aria-label={`Limite mensal de ${item.nome_categoria}`} onBlur={(event) => void saveMonthlyBudget(item.id, event.target.value)} className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-right text-xs text-slate-700" /></div></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${ratio > 1 ? "bg-red-500" : ratio > 0.8 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(ratio * 100, 100)}%` }} /></div></div>; })}</div> : <EmptyState text="Ainda não existem limites orçamentais configurados." />}
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-900">Movimentos recentes</h2><p className="mb-4 text-sm text-slate-500">Últimos registos do agregado.</p><div className="space-y-3">{movements.slice(0, 6).map((item) => <div key={item.id} className="flex items-center gap-3"><div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${item.tipo_movimento === "rendimento" ? "bg-emerald-50 text-emerald-700" : item.tipo_movimento === "transferencia" || item.tipo_movimento === "investimento" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>{item.tipo_movimento === "rendimento" ? <ArrowDownLeft className="h-4 w-4" /> : item.tipo_movimento === "transferencia" || item.tipo_movimento === "investimento" ? <ArrowLeftRight className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{item.descricao}</p><p className="text-xs text-slate-500">{dateLabel(item.data)} · {item.categoria?.nome_subcategoria ?? "Sem categoria"}</p></div><span className={`shrink-0 text-sm font-semibold ${item.tipo_movimento === "rendimento" ? "text-emerald-700" : "text-slate-800"}`}>{item.tipo_movimento === "rendimento" ? "+" : item.tipo_movimento === "despesa" || item.tipo_movimento === "reembolso" ? "−" : ""}{money(Number(item.valor))}</span></div>)}{!movements.length && <EmptyState text="Ainda não existem movimentos. Podes registar um ou importar um extrato." />}</div></section>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <MovementForm categories={categories} accounts={accounts} type={formType} setType={setFormType} date={formDate} setDate={setFormDate} description={formDescription} setDescription={setFormDescription} amount={formAmount} setAmount={setFormAmount} category={formCategory} setCategory={setFormCategory} account={formAccount} setAccount={setFormAccount} destination={formDestination} setDestination={setFormDestination} availableCategories={availableCategories} saving={saving} onSubmit={addMovement} />
            <AccountsPanel accounts={accounts} name={newAccountName} setName={setNewAccountName} type={newAccountType} setType={setNewAccountType} onSubmit={addAccount} saving={saving} />
          </div>
        </div>}
        {tab === "movements" && <div className="space-y-4">
          <MovementForm categories={categories} accounts={accounts} type={formType} setType={setFormType} date={formDate} setDate={setFormDate} description={formDescription} setDescription={setFormDescription} amount={formAmount} setAmount={setFormAmount} category={formCategory} setCategory={setFormCategory} account={formAccount} setAccount={setFormAccount} destination={formDestination} setDestination={setFormDestination} availableCategories={availableCategories} saving={saving} onSubmit={addMovement} />
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-200 p-4"><h2 className="font-semibold text-slate-900">Histórico de movimentos</h2><p className="text-sm text-slate-500">Até 5.000 movimentos mais recentes.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Data</th><th className="px-4 py-3">Descrição</th><th className="px-4 py-3">Categoria</th><th className="px-4 py-3">Conta / cartão</th><th className="px-4 py-3">Tipo</th><th className="px-4 py-3 text-right">Valor</th></tr></thead><tbody className="divide-y divide-slate-100">{movements.map((item) => <tr key={item.id} className="hover:bg-slate-50"><td className="whitespace-nowrap px-4 py-3 text-slate-500">{dateLabel(item.data)}</td><td className="max-w-xs truncate px-4 py-3 font-medium text-slate-800">{item.descricao}</td><td className="px-4 py-3"><select value={item.categoria_id ?? ""} onChange={(event) => void updateMovementCategory(item.id, event.target.value)} className="max-w-52 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs"><option value="">A classificar</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.nome_subcategoria}</option>)}</select></td><td className="px-4 py-3 text-slate-600">{item.conta?.nome ?? "—"}</td><td className="px-4 py-3 capitalize text-slate-500">{item.tipo_movimento === "por_classificar" ? "A classificar" : item.tipo_movimento}</td><td className="whitespace-nowrap px-4 py-3 text-right font-semibold">{money(Number(item.valor))}</td></tr>)}{!movements.length && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">Ainda não existem movimentos.</td></tr>}</tbody></table></div></section>
        </div>}
        {tab === "import" && <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-3"><div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700"><FileSpreadsheet className="h-6 w-6" /></div><div><h2 className="font-semibold text-slate-900">Importar Excel ou CSV</h2><p className="text-sm text-slate-500">O ficheiro é lido no navegador e não é guardado.</p></div></div><label className="mb-2 block text-sm font-medium text-slate-700">Conta ou cartão de origem</label><select value={defaultImportAccount} onChange={(event) => setDefaultImportAccount(event.target.value)} className="mb-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="">Selecionar conta/cartão…</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.nome}</option>)}</select><label htmlFor="finance-file" className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-9 text-center transition hover:border-emerald-400 hover:bg-emerald-50/40"><Upload className="mb-3 h-7 w-7 text-slate-400" /><span className="text-sm font-semibold text-slate-800">Selecionar ficheiro</span><span className="mt-1 text-xs text-slate-500">Excel (.xlsx, .xls) ou CSV</span><input id="finance-file" type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(event) => void handleFile(event.target.files?.[0])} /></label>{fileName && <><p className="mt-3 truncate text-xs text-slate-500">Ficheiro: {fileName}</p>{sheetNames.length > 1 && <div className="mt-3"><label className="mb-1 block text-xs font-semibold text-slate-600">Folha a importar</label><select value={selectedSheet} onChange={(event) => void handleFile(undefined, event.target.value)} className="field">{sheetNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></div>}</>}<div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600"><p className="font-semibold text-slate-800">Campos reconhecidos</p><ul className="mt-2 list-disc space-y-1 pl-5"><li>Data, data-valor, descrição e valor.</li><li>Subcategoria, fluxo e conta, quando disponíveis.</li><li>A folha <strong>ContaCorrente</strong> da tua planilha atual.</li><li>Duplicados por conta, data, descrição e valor.</li></ul></div></section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-slate-900">Pré-visualização</h2><p className="text-sm text-slate-500">Revê e corrige categorias antes de confirmar.</p></div>{previewRows.length > 0 && <button type="button" onClick={async () => setPreviewRows(await checkDuplicates(previewRows))} disabled={saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Verificar duplicados</button>}</div>
            {previewRows.length ? <><div className="mb-3 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">{previewRows.length} linhas válidas</span><span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">{previewRows.filter((row) => !row.categoriaId).length} sem categoria</span><span className="rounded-full bg-red-50 px-2.5 py-1 text-red-700">{previewRows.filter((row) => row.duplicate).length} duplicados</span></div><div className="max-h-[520px] overflow-auto rounded-lg border border-slate-200"><table className="w-full min-w-[640px] text-left text-xs"><thead className="sticky top-0 bg-slate-50 text-slate-500"><tr><th className="px-3 py-2">Data / descrição</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Categoria</th><th className="px-3 py-2 text-right">Valor</th></tr></thead><tbody className="divide-y divide-slate-100">{previewRows.slice(0, 100).map((row) => <tr key={row.key} className={row.duplicate ? "bg-red-50/70" : ""}><td className="max-w-[220px] px-3 py-2"><p className="font-medium text-slate-800">{row.descricao}</p><p className="text-slate-500">{dateLabel(row.data)}</p></td><td className="px-3 py-2 capitalize text-slate-600">{row.tipo === "por_classificar" ? "A classificar" : row.tipo}</td><td className="px-3 py-2"><select value={row.categoriaId ?? ""} onChange={(event) => { const categoryId = event.target.value || null; const category = categories.find((item) => item.id === categoryId); setPreviewRows((current) => current.map((item) => item.key === row.key ? { ...item, categoriaId: categoryId, tipo: movementTypeForCategory(category) } : item)); } } className="max-w-48 rounded-md border border-slate-200 bg-white px-2 py-1.5"><option value="">Sem categoria</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.nome_subcategoria}</option>)}</select></td><td className="whitespace-nowrap px-3 py-2 text-right font-semibold">{money(row.valor)}{row.duplicate && <span className="ml-1 block text-[10px] font-normal text-red-600">Duplicado</span>}</td></tr>)}</tbody></table></div>{previewRows.length > 100 && <p className="mt-2 text-xs text-slate-500">A mostrar as primeiras 100 linhas; as restantes também serão importadas.</p>}<button type="button" onClick={() => void importMovements()} disabled={importing || !previewRows.some((row) => !row.duplicate)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{importing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Confirmar importação</button></> : <EmptyState text="Seleciona um ficheiro para ver os movimentos antes de os importar." />}
          </section>
        </div>}
      </>}
    </div>
  );
}

function SummaryCard({ title, value, detail, icon, positive }: { title: string; value: string; detail: string; icon: React.ReactNode; positive?: boolean }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3 flex items-center justify-between gap-2"><p className="text-sm font-medium text-slate-500">{title}</p><span className="rounded-lg bg-slate-100 p-2 text-slate-500">{icon}</span></div><p className={`text-2xl font-bold tracking-tight ${positive === undefined ? "text-slate-900" : positive ? "text-emerald-700" : "text-red-700"}`}>{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>;
}
function EmptyState({ text }: { text: string }) { return <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">{text}</div>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block space-y-1.5"><span className="text-xs font-semibold text-slate-600">{label}</span>{children}</label>; }

function MovementForm(props: {
  categories: Category[]; accounts: Account[]; type: string; setType: (value: string) => void;
  date: string; setDate: (value: string) => void; description: string; setDescription: (value: string) => void;
  amount: string; setAmount: (value: string) => void; category: string; setCategory: (value: string) => void;
  account: string; setAccount: (value: string) => void; destination: string; setDestination: (value: string) => void;
  availableCategories: Category[]; saving: boolean; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  return <form onSubmit={props.onSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><Plus className="h-5 w-5 text-emerald-700" /><h2 className="font-semibold text-slate-900">Novo movimento</h2></div><div className="grid gap-3 sm:grid-cols-2">
    <Field label="Tipo"><select value={props.type} onChange={(event) => { props.setType(event.target.value); props.setCategory(""); }} className="field"><option value="despesa">Despesa</option><option value="rendimento">Rendimento / benefício</option><option value="transferencia">Transferência</option><option value="investimento">Investimento</option><option value="reembolso">Reembolso</option></select></Field>
    <Field label="Data"><input required type="date" value={props.date} onChange={(event) => props.setDate(event.target.value)} className="field" /></Field>
    <Field label="Descrição"><input required value={props.description} onChange={(event) => props.setDescription(event.target.value)} placeholder="Ex.: Supermercado" className="field" /></Field>
    <Field label="Valor (€)"><input required inputMode="decimal" value={props.amount} onChange={(event) => props.setAmount(event.target.value)} placeholder="0,00" className="field" /></Field>
    <Field label="Categoria / subcategoria"><select required value={props.category} onChange={(event) => props.setCategory(event.target.value)} className="field"><option value="">Selecionar categoria…</option>{props.availableCategories.map((category) => <option key={category.id} value={category.id}>{category.nome_subcategoria}</option>)}</select></Field>
    <Field label="Conta / meio de pagamento"><select value={props.account} onChange={(event) => props.setAccount(event.target.value)} className="field"><option value="">Não especificado</option>{props.accounts.map((account) => <option key={account.id} value={account.id}>{account.nome}</option>)}</select></Field>
    {props.type === "transferencia" && <Field label="Conta de destino"><select value={props.destination} onChange={(event) => props.setDestination(event.target.value)} className="field"><option value="">Selecionar destino…</option>{props.accounts.map((account) => <option key={account.id} value={account.id}>{account.nome}</option>)}</select></Field>}
  </div><button disabled={props.saving} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{props.saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Guardar movimento</button></form>;
}

function AccountsPanel(props: { accounts: Account[]; name: string; setName: (value: string) => void; type: string; setType: (value: string) => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void; saving: boolean }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><Wallet className="h-5 w-5 text-slate-500" /><h2 className="font-semibold text-slate-900">Contas e cartões</h2></div><div className="space-y-2">{props.accounts.map((account) => <div key={account.id} className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5"><span className="rounded-lg bg-white p-2 text-slate-500">{account.tipo === "cartao_credito" ? <CreditCard className="h-4 w-4" /> : account.tipo === "cartao_refeicao" ? <Banknote className="h-4 w-4" /> : <Wallet className="h-4 w-4" />}</span><div className="min-w-0"><p className="truncate text-sm font-medium text-slate-800">{account.nome}</p><p className="text-xs text-slate-500">{account.tipo.replaceAll("_", " ")}</p></div></div>)}{!props.accounts.length && <EmptyState text="Adiciona a primeira conta ou cartão." />}</div><form onSubmit={props.onSubmit} className="mt-5 border-t border-slate-100 pt-4"><p className="mb-3 text-sm font-semibold text-slate-800">Adicionar conta ou cartão</p><div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><input value={props.name} onChange={(event) => props.setName(event.target.value)} placeholder="Nome (ex.: Cartão Visa)" className="field" /><select value={props.type} onChange={(event) => props.setType(event.target.value)} className="field"><option value="conta_bancaria">Conta bancária</option><option value="cartao_credito">Cartão de crédito</option><option value="cartao_refeicao">Cartão refeição</option><option value="dinheiro">Dinheiro</option><option value="outro">Outro</option></select><button disabled={props.saving || !props.name.trim()} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"><Plus className="h-4 w-4" /></button></div></form></section>;
}
