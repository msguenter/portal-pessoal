"use client";

import React, { useEffect, useState, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import {
  TrendingUp,
  Landmark,
  Users,
  PlusCircle,
  RefreshCw,
  Edit3,
  Plus,
  X,
  Wallet,
} from "lucide-react";

interface AporteBR { id: string; ativo_id: string; data_aporte: string; valor_aportado: number; quantidade_cotas: number; observacoes: string | null; }

interface AtivoBR {
  id: string;
  ativo: string;
  indice: string;
  conta: string;
  data_aplicacao: string | null;
  valor_aplicado: number;
  valor_atual: number;
  quantidade_cotas: number;
  observacoes: string | null;
  aportes?: AporteBR[];
}

interface TerceiroCota {
  id: string;
  beneficiario: string;
  quantidade_cotas: number;
  valor_cota_atual: number;
  ultimo_aporte_em: string | null;
}

function formatarBRL(valor: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor);
}

function calcularRendimento(dataInicio: string | null, aplicado: number, atual: number) {
  const rendimento = atual - aplicado;
  const rendimentoPercentual = aplicado > 0 ? (rendimento / aplicado) * 100 : 0;

  if (!dataInicio) {
    return { rendimento, rendimentoPercentual, mediaMensal: null as number | null, mediaAnual: null as number | null };
  }

  const inicio = new Date(`${dataInicio}T00:00:00Z`).getTime();
  const hoje = new Date();
  const hojeUTC = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const dias = Math.max(0, Math.floor((hojeUTC - inicio) / 86400000));
  const meses = dias / 30.4375;
  const anos = dias / 365.25;

  return {
    rendimento,
    rendimentoPercentual,
    mediaMensal: meses > 0 ? rendimento / meses : null,
    mediaAnual: anos > 0 ? rendimento / anos : null,
  };
}

function formatarData(data: string | null) {
  return data
    ? new Date(`${data}T12:00:00`).toLocaleDateString("pt-BR")
    : "—";
}

export default function InvestimentosBRPage() {
  const [ativos, setAtivos] = useState<AtivoBR[]>([]);
  const [terceiros, setTerceiros] = useState<TerceiroCota[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  // Cotação EUR/BRL obtida online (não altera os valores da carteira)
  const [cotacaoEuro, setCotacaoEuro] = useState<{ rate: number; date: string } | null>(null);
  const [loadingCotacao, setLoadingCotacao] = useState(false);
  const [erroCotacao, setErroCotacao] = useState<string | null>(null);

  // Controle das Cotas de Terceiros
  const [cotaSelicInput, setCotaSelicInput] = useState("20120.75");
  const [cotacaoSelicData, setCotacaoSelicData] = useState<{ pu: number; dataBase: string; vencimento: string } | null>(null);
  const [loadingCotacaoSelic, setLoadingCotacaoSelic] = useState(false);
  const [erroCotacaoSelic, setErroCotacaoSelic] = useState<string | null>(null);
  const [valorAporteMensal, setValorAporteMensal] = useState("50");

  // Formulário de Ativo Próprio
  const [editId, setEditId] = useState<string | null>(null);
  const [ativoForm, setAtivoForm] = useState("");
  const [indiceForm, setIndiceForm] = useState("Selic");
  const [contaForm, setContaForm] = useState("C6");
  const [dataForm, setDataForm] = useState("");
  const [aplicadoForm, setAplicadoForm] = useState("");
  const [atualForm, setAtualForm] = useState("");
  const [quantidadeCotasForm, setQuantidadeCotasForm] = useState("0");
  const [obsForm, setObsForm] = useState("");
  const [aporteAtivoId, setAporteAtivoId] = useState<string | null>(null);
  const [editAporteId, setEditAporteId] = useState<string | null>(null);
  const [aporteDataForm, setAporteDataForm] = useState(new Date().toISOString().slice(0, 10));
  const [aporteValorForm, setAporteValorForm] = useState("");
  const [aporteCotasForm, setAporteCotasForm] = useState("0");
  const [aporteObsForm, setAporteObsForm] = useState("");
  const [historicoAbertoId, setHistoricoAbertoId] = useState<string | null>(null);

  async function carregarDados() {
    setLoading(true);
    const [resAtivos, resTerceiros, resAportes] = await Promise.all([
      supabase
        .from("investimentos_br_ativos")
        .select("*")
        .order("valor_atual", { ascending: false }),
      supabase
        .from("investimentos_br_terceiros")
        .select("*")
        .order("quantidade_cotas", { ascending: false }),
      supabase.from("investimentos_br_aportes").select("*").order("data_aporte", { ascending: true }),
    ]);

    if (resAtivos.error) {
      setMensagem(`Erro ativos: ${resAtivos.error.message}`);
    } else if (resAtivos.data) {
      const aportes = resAportes.data || [];
      const ativosComAportes = resAtivos.data.map((ativo: AtivoBR) => {
        const historico = aportes.filter((ap: AporteBR) => ap.ativo_id === ativo.id);
        const totalAplicado = historico.reduce((sum: number, ap: AporteBR) => sum + Number(ap.valor_aportado), 0);
        const totalCotas = historico.reduce((sum: number, ap: AporteBR) => sum + Number(ap.quantidade_cotas), 0);
        return { ...ativo, aportes: historico, valor_aplicado: totalAplicado, quantidade_cotas: totalCotas,
          data_aplicacao: historico[0]?.data_aporte || ativo.data_aplicacao };
      });
      setAtivos(ativosComAportes);
    }

    if (resTerceiros.error) {
      setMensagem(`Erro terceiros: ${resTerceiros.error.message}`);
    } else if (resTerceiros.data) {
      setTerceiros(resTerceiros.data);
      if (resTerceiros.data.length > 0) {
        setCotaSelicInput(String(resTerceiros.data[0].valor_cota_atual));
      }
    }
    setLoading(false);
  }

  async function atualizarCotacaoSelic() {
    setLoadingCotacaoSelic(true);
    setErroCotacaoSelic(null);
    try {
      const response = await fetch("/api/tesouro-selic-2031", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || typeof data.pu !== "number" || !Number.isFinite(data.pu) || data.pu <= 0) {
        throw new Error(data.error || "Não foi possível obter o PU do Tesouro Selic 2031.");
      }
      setCotaSelicInput(String(data.pu));
      setCotacaoSelicData({ pu: data.pu, dataBase: data.dataBase, vencimento: data.vencimento });
    } catch (error) {
      setErroCotacaoSelic(error instanceof Error ? error.message : "Erro ao consultar o Tesouro Transparente.");
    } finally {
      setLoadingCotacaoSelic(false);
    }
  }

  async function atualizarCotacaoEuro() {
    setLoadingCotacao(true);
    setErroCotacao(null);
    try {
      const response = await fetch("/api/exchange-rate", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Não foi possível obter a cotação.");
      }
      setCotacaoEuro({ rate: data.rate, date: data.date });
    } catch (error) {
      setErroCotacao(error instanceof Error ? error.message : "Erro ao consultar a cotação.");
    } finally {
      setLoadingCotacao(false);
    }
  }

  useEffect(() => {
    carregarDados().then(() => atualizarCotacaoSelic());
    atualizarCotacaoEuro();
  }, []);

  function limparForm() {
    setEditId(null);
    setAtivoForm("");
    setIndiceForm("Selic");
    setContaForm("C6");
    setDataForm("");
    setAplicadoForm("");
    setAtualForm("");
    setQuantidadeCotasForm("0");
    setObsForm("");
    setAporteAtivoId(null);
    setAporteValorForm("");
    setAporteCotasForm("0");
    setAporteObsForm("");
  }

  function carregarParaEdicao(item: AtivoBR) {
    setEditId(item.id);
    setAtivoForm(item.ativo);
    setIndiceForm(item.indice);
    setContaForm(item.conta);
    setDataForm(item.data_aplicacao || "");
    setAplicadoForm(String(item.valor_aplicado));
    setAtualForm(String(item.valor_atual));
    setQuantidadeCotasForm(String(item.quantidade_cotas ?? 0));
    setObsForm(item.observacoes || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSalvarAtivo(e: React.FormEvent) {
    e.preventDefault();
    if (!ativoForm.trim()) return;
    setSaving(true);
    setMensagem(null);

    const payload = {
      ativo: ativoForm.trim(),
      indice: indiceForm.trim(),
      conta: contaForm.trim(),
      data_aplicacao: dataForm || null,
      valor_aplicado: 0,
      valor_atual: parseFloat(atualForm.replace(",", ".")) || 0,
      quantidade_cotas: 0,
      observacoes: obsForm.trim() || null,
    };

    let error: { message: string } | null = null;
    if (editId) {
      const result = await supabase.from("investimentos_br_ativos").update(payload).eq("id", editId);
      error = result.error;
    } else {
      const valor = parseFloat(aplicadoForm.replace(",", ".")) || 0;
      const qtd = parseFloat(quantidadeCotasForm.replace(",", ".")) || 0;
      const { data: existente, error: erroBusca } = await supabase
        .from("investimentos_br_ativos").select("id, valor_atual")
        .ilike("ativo", ativoForm.trim()).ilike("conta", contaForm.trim()).maybeSingle();
      if (erroBusca) error = erroBusca;
      else if (existente) {
        const aporte = await supabase.from("investimentos_br_aportes").insert({
          ativo_id: existente.id, data_aporte: dataForm, valor_aportado: valor,
          quantidade_cotas: qtd, observacoes: obsForm.trim() || null,
        });
        error = aporte.error;
        if (!error) {
          const saldo = await supabase.from("investimentos_br_ativos")
            .update({ valor_atual: Number(existente.valor_atual) + valor }).eq("id", existente.id);
          error = saldo.error;
        }
      } else {
        const result = await supabase.from("investimentos_br_ativos").insert(payload).select("id").single();
        error = result.error;
        if (!error && result.data) {
          const aporte = await supabase.from("investimentos_br_aportes").insert({
            ativo_id: result.data.id, data_aporte: dataForm, valor_aportado: valor,
            quantidade_cotas: qtd, observacoes: obsForm.trim() || null,
          });
          error = aporte.error;
        }
      }
    }

    if (error) {
      setMensagem(`Erro: ${error.message}`);
    } else {
      setMensagem(editId ? "Posição atualizada!" : "Ativo existente atualizado com novo aporte, ou nova posição criada!");
      limparForm();
      await carregarDados();
      setTimeout(() => setMensagem(null), 3000);
    }
    setSaving(false);
  }

  function iniciarEdicaoAporte(ativoId: string, aporte: AporteBR) {
    setAporteAtivoId(ativoId);
    setEditAporteId(aporte.id);
    setAporteDataForm(aporte.data_aporte);
    setAporteValorForm(String(aporte.valor_aportado));
    setAporteCotasForm(String(aporte.quantidade_cotas));
    setAporteObsForm(aporte.observacoes || "");
  }

  function cancelarEdicaoAporte() {
    setAporteAtivoId(null);
    setEditAporteId(null);
    setAporteValorForm("");
    setAporteCotasForm("0");
    setAporteObsForm("");
  }

  async function handleAdicionarAporte(e: React.FormEvent) {
    e.preventDefault();
    const novoValor = Number(aporteValorForm.replace(",", "."));
    const novaQtd = Number(aporteCotasForm.replace(",", ".")) || 0;
    if (!aporteAtivoId || !aporteDataForm || !Number.isFinite(novoValor) || novoValor <= 0) return;
    setSaving(true);
    setMensagem(null);

    let error: { message: string } | null = null;
    if (editAporteId) {
      const ativo = ativos.find((item) => item.id === aporteAtivoId);
      const anterior = ativo?.aportes?.find((item) => item.id === editAporteId);
      if (!anterior) error = { message: "Não foi possível localizar o aporte selecionado." };
      else {
        const atualizacao = await supabase.from("investimentos_br_aportes").update({
          data_aporte: aporteDataForm,
          valor_aportado: novoValor,
          quantidade_cotas: novaQtd,
          observacoes: aporteObsForm.trim() || null,
        }).eq("id", editAporteId).eq("ativo_id", aporteAtivoId);
        error = atualizacao.error;
        if (!error) {
          const diferenca = novoValor - Number(anterior.valor_aportado);
          const saldo = await supabase.from("investimentos_br_ativos")
            .update({ valor_atual: Math.max(0, Number(ativo?.valor_atual || 0) + diferenca) })
            .eq("id", aporteAtivoId);
          error = saldo.error;
        }
      }
    } else {
      const insercao = await supabase.from("investimentos_br_aportes").insert({
        ativo_id: aporteAtivoId, data_aporte: aporteDataForm,
        valor_aportado: novoValor, quantidade_cotas: novaQtd,
        observacoes: aporteObsForm.trim() || null,
      });
      error = insercao.error;
      if (!error) {
        const ativo = ativos.find((item) => item.id === aporteAtivoId);
        const saldo = await supabase.from("investimentos_br_ativos")
          .update({ valor_atual: Number(ativo?.valor_atual || 0) + novoValor })
          .eq("id", aporteAtivoId);
        error = saldo.error;
      }
    }

    if (error) setMensagem(`Erro ao guardar aporte: ${error.message}`);
    else {
      setMensagem(editAporteId ? "Aporte atualizado com sucesso!" : "Aporte registado com sucesso!");
      cancelarEdicaoAporte();
      await carregarDados();
    }
    setSaving(false);
  }

  async function handleExcluirAporte(ativoId: string, aporte: AporteBR) {
    const confirmar = window.confirm(`Excluir o aporte de ${formatarBRL(Number(aporte.valor_aportado))} em ${formatarData(aporte.data_aporte)}? Esta ação não pode ser desfeita.`);
    if (!confirmar) return;
    setSaving(true);
    setMensagem(null);
    const { error } = await supabase.from("investimentos_br_aportes").delete().eq("id", aporte.id).eq("ativo_id", ativoId);
    if (error) setMensagem(`Erro ao excluir aporte: ${error.message}`);
    else {
      const ativo = ativos.find((item) => item.id === ativoId);
      const saldo = await supabase.from("investimentos_br_ativos")
        .update({ valor_atual: Math.max(0, Number(ativo?.valor_atual || 0) - Number(aporte.valor_aportado)) })
        .eq("id", ativoId);
      if (saldo.error) setMensagem(`Aporte excluído, mas ocorreu um erro ao ajustar o saldo: ${saldo.error.message}`);
      else setMensagem("Aporte excluído com sucesso.");
      if (editAporteId === aporte.id) cancelarEdicaoAporte();
      await carregarDados();
    }
    setSaving(false);
  }

  // Atualizar apenas o preço da cota Selic dos terceiros
  async function handleAtualizarCotaTerceiros() {
    const novaCota = parseFloat(cotaSelicInput.replace(",", "."));
    if (!novaCota || novaCota <= 0) return;
    setSaving(true);
    setMensagem(null);

    const updates = terceiros.map((t) =>
      supabase
        .from("investimentos_br_terceiros")
        .update({ valor_cota_atual: novaCota })
        .eq("id", t.id)
    );

    await Promise.all(updates);
    setMensagem(`Valor da cota atualizado para ${formatarBRL(novaCota)}!`);
    await carregarDados();
    setTimeout(() => setMensagem(null), 3500);
    setSaving(false);
  }

  // Somar o equivalente a R$ 50 (ou valor definido) em cotas para cada um dos 7 beneficiários
  async function handleAporteMensalTerceiros() {
    const novaCota = parseFloat(cotaSelicInput.replace(",", "."));
    const aporteReais = parseFloat(valorAporteMensal.replace(",", "."));
    if (!novaCota || novaCota <= 0 || !aporteReais || aporteReais <= 0) return;

    setSaving(true);
    setMensagem(null);

    const cotasAdicionais = aporteReais / novaCota;
    const hoje = new Date().toISOString().split("T")[0];

    const updates = terceiros.map((t) => {
      const novaQtd = Number((Number(t.quantidade_cotas) + cotasAdicionais).toFixed(6));
      return supabase
        .from("investimentos_br_terceiros")
        .update({
          quantidade_cotas: novaQtd,
          valor_cota_atual: novaCota,
          ultimo_aporte_em: hoje,
        })
        .eq("id", t.id);
    });

    await Promise.all(updates);
    setMensagem(
      `+${formatarBRL(aporteReais)} (+${cotasAdicionais.toFixed(6)} cotas) adicionados para cada um dos ${terceiros.length} beneficiários!`
    );
    await carregarDados();
    setTimeout(() => setMensagem(null), 4500);
    setSaving(false);
  }

  const resumo = useMemo(() => {
    const totalAplicado = ativos.reduce((acc, a) => acc + Number(a.valor_aplicado), 0);
    const totalBruto = ativos.reduce((acc, a) => acc + Number(a.valor_atual), 0);

    const cotaRef = parseFloat(cotaSelicInput.replace(",", ".")) || 20120.75;
    const totalTerceiros = terceiros.reduce(
      (acc, t) => acc + Number(t.quantidade_cotas) * cotaRef,
      0
    );

    const patrimonioLiquidoBRL = totalBruto - totalTerceiros;
    // Agrupamento por Indexador (já descontando terceiros do Selic para refletir a alocação líquida real)
    const porIndice: Record<string, number> = {};
    for (const a of ativos) {
      let val = Number(a.valor_atual);
      if (a.indice.toLowerCase() === "selic") {
        val = Math.max(0, val - totalTerceiros);
      }
      porIndice[a.indice] = (porIndice[a.indice] || 0) + val;
    }

    const alocacaoIndices = Object.entries(porIndice)
      .map(([indice, valor]) => ({
        indice,
        valor,
        percentual: patrimonioLiquidoBRL > 0 ? (valor / patrimonioLiquidoBRL) * 100 : 0,
      }))
      .sort((a, b) => b.valor - a.valor);

    return {
      totalAplicado,
      totalBruto,
      totalTerceiros,
      patrimonioLiquidoBRL,
      alocacaoIndices,
    };
  }, [ativos, terceiros, cotaSelicInput]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho + Câmbio rápido */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-emerald-600" />
            Investimentos Brasil
          </h1>
          <p className="text-sm text-slate-500">
            Carteira ativa, patrimônio líquido próprio e custódia de terceiros
          </p>
        </div>

        <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm self-start">
          <div>
            <div className="text-xs font-medium text-slate-500">Cotação do euro</div>
            <div className="text-sm font-bold text-slate-900">
              {cotacaoEuro
                ? `1 € = R$ ${cotacaoEuro.rate.toLocaleString("pt-PT", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`
                : loadingCotacao ? "A consultar..." : "Indisponível"}
            </div>
            <div className="text-[10px] text-slate-400">
              {cotacaoEuro
                ? `Referência de ${new Date(`${cotacaoEuro.date}T12:00:00Z`).toLocaleDateString("pt-PT")}`
                : erroCotacao || "Taxa de referência diária"}
            </div>
          </div>
          <button
            type="button"
            onClick={atualizarCotacaoEuro}
            disabled={loadingCotacao}
            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg disabled:opacity-50"
            title="Atualizar cotação"
            aria-label="Atualizar cotação do euro"
          >
            <RefreshCw className={`w-4 h-4 ${loadingCotacao ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {mensagem && (
        <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2.5 rounded-xl">
          {mensagem}
        </div>
      )}

      {/* 4 KPIs Principais */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs sm:text-sm">
            <span>Líquido Próprio</span>
            <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-emerald-700">
            {formatarBRL(resumo.patrimonioLiquidoBRL)}
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-600">
            {cotacaoEuro
              ? new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(resumo.patrimonioLiquidoBRL / cotacaoEuro.rate)
              : loadingCotacao ? "A calcular EUR..." : "EUR indisponível"}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs sm:text-sm">
            <span>Total Bruto</span>
            <Landmark className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-slate-900">
            {formatarBRL(resumo.totalBruto)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs sm:text-sm">
            <span>Cotas Terceiros</span>
            <Users className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-amber-700">
            {formatarBRL(resumo.totalTerceiros)}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Embutido no Tesouro Selic
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs sm:text-sm">
            <span>Valor Aplicado</span>
            <TrendingUp className="w-4 h-4 text-indigo-600 shrink-0" />
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-slate-900">
            {formatarBRL(resumo.totalAplicado)}
          </div>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">
            Resultado: {formatarBRL(resumo.totalBruto - resumo.totalAplicado)}
          </p>
        </div>
      </div>

      {/* Gráfico de Alocação Líquida por Indexador */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">
            Alocação Líquida por Indexador
          </h2>
          <span className="text-xs text-slate-400">
            Já descontando cotas de terceiros
          </span>
        </div>

        <div className="space-y-3 pt-1">
          {resumo.alocacaoIndices.map((item) => (
            <div key={item.indice}>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700">{item.indice}</span>
                <span className="text-slate-600">
                  {formatarBRL(item.valor)} ({item.percentual.toFixed(1)}%)
                </span>
              </div>
              <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, item.percentual)}%` }}
                  className="bg-emerald-600 h-full rounded-full transition-all"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabela de Ativos Próprios + Formulário */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">
            Carteira Própria ({ativos.length} ativos)
          </h2>
          {loading && <span className="text-xs text-slate-400">A carregar...</span>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="px-4 py-3">Ativo</th>
                <th className="px-4 py-3">Índice / Conta</th>
                <th className="px-4 py-3">Data início</th>
                <th className="px-4 py-3 text-right">Aplicado</th>
                <th className="px-4 py-3 text-right">Qtd. Cotas</th>
                <th className="px-4 py-3 text-right">Atual</th>
                <th className="px-4 py-3 text-right">Rendimento total</th>
                <th className="px-4 py-3 text-right">Média mensal</th>
                <th className="px-4 py-3 text-right">Média anual</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ativos.map((a) => {
                const aplicado = Number(a.valor_aplicado);
                const atual = Number(a.valor_atual);
                const rendimento = calcularRendimento(a.data_aplicacao, aplicado, atual);
                const isSelic = a.indice.toLowerCase() === "selic";

                return (
                  <React.Fragment key={a.id}>
                  <tr className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div>{a.ativo}</div>
                      {isSelic && (
                        <div className="text-[11px] text-emerald-700 font-normal">
                          Líquido próprio: {formatarBRL(Math.max(0, atual - resumo.totalTerceiros))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 font-medium text-slate-700">
                        {a.indice}
                      </span>{" "}
                      <span className="text-slate-400 ml-1">{a.conta}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatarData(a.data_aplicacao)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600 whitespace-nowrap">
                      {formatarBRL(aplicado)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 whitespace-nowrap">
                      {Number(a.quantidade_cotas ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 8 })}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {formatarBRL(atual)}
                    </td>
                    <td className={`px-4 py-3 text-right text-xs font-semibold whitespace-nowrap ${rendimento.rendimento >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      <div>{rendimento.rendimento >= 0 ? "+" : ""}{formatarBRL(rendimento.rendimento)}</div>
                      <div className="text-[11px] font-normal">{rendimento.rendimentoPercentual >= 0 ? "+" : ""}{rendimento.rendimentoPercentual.toFixed(2)}%</div>
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600 whitespace-nowrap">
                      {rendimento.mediaMensal === null ? "—" : formatarBRL(rendimento.mediaMensal)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-600 whitespace-nowrap">
                      {rendimento.mediaAnual === null ? "—" : formatarBRL(rendimento.mediaAnual)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button type="button" onClick={() => { setAporteAtivoId(a.id); setAporteDataForm(new Date().toISOString().slice(0, 10)); }} className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg" title="Adicionar aporte"><PlusCircle className="w-4 h-4" /></button>
                      <button type="button" onClick={() => setHistoricoAbertoId(historicoAbertoId === a.id ? null : a.id)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="Ver histórico de aportes"><Users className="w-4 h-4" /></button>
                      <button
                        type="button"
                        onClick={() => carregarParaEdicao(a)}
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                        title="Atualizar saldo ou editar ativo"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                  {historicoAbertoId === a.id && (
                    <tr><td colSpan={10} className="px-5 py-3 bg-slate-50">
                      <div className="text-xs font-semibold text-slate-600 mb-2">Histórico de aportes — {a.aportes?.length || 0}</div>
                      <div className="space-y-2">{(a.aportes || []).map((ap) => (
                        <div key={ap.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                          <div className="flex flex-wrap gap-x-5 gap-y-1">
                            <span className="font-medium">{formatarData(ap.data_aporte)}</span>
                            <span>{formatarBRL(Number(ap.valor_aportado))}</span>
                            <span>{Number(ap.quantidade_cotas).toLocaleString("pt-BR", { maximumFractionDigits: 8 })} cotas</span>
                            {ap.observacoes && <span>{ap.observacoes}</span>}
                            {a.aportes?.[0]?.id === ap.id && <span className="font-semibold text-emerald-700">Início da posição</span>}
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" disabled={saving} onClick={() => iniciarEdicaoAporte(a.id, ap)} className="rounded-md px-2 py-1 font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50">Editar</button>
                            <button type="button" disabled={saving} onClick={() => handleExcluirAporte(a.id, ap)} className="rounded-md px-2 py-1 font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50">Excluir</button>
                          </div>
                        </div>
                      ))}</div>
                    </td></tr>
                  )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Formulário de Edição / Novo Ativo */}
        <form
          onSubmit={handleSalvarAtivo}
          className="p-5 bg-slate-50/70 border-t border-slate-200 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              {editId ? `Atualizando posição: ${ativoForm}` : "Adicionar Novo Ativo e Primeiro Aporte"}
            </h3>
            {editId && (
              <button
                type="button"
                onClick={limparForm}
                className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Cancelar
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-8 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nome do Ativo
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Tesouro Selic 2031"
                value={ativoForm}
                onChange={(e) => setAtivoForm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Indexador
              </label>
              <input
                type="text"
                required
                placeholder="Selic, CDI, Pré..."
                value={indiceForm}
                onChange={(e) => setIndiceForm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Corretora
              </label>
              <input
                type="text"
                required
                placeholder="C6, XP, Inter..."
                value={contaForm}
                onChange={(e) => setContaForm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Data de Início
              </label>
              <input
                type="date"
                required
                disabled={Boolean(editId)}
                value={dataForm}
                onChange={(e) => setDataForm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Aplicado (R$)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={aplicadoForm}
                disabled={Boolean(editId)}
                onChange={(e) => setAplicadoForm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Quantidade de Cotas
              </label>
              <input
                type="number"
                min="0"
                step="0.00000001"
                required
                value={quantidadeCotasForm}
                disabled={Boolean(editId)}
                onChange={(e) => setQuantidadeCotasForm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Valor Atual (R$)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={atualForm}
                onChange={(e) => setAtualForm(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-5 py-2 rounded-xl text-sm font-medium transition disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {saving ? "A guardar..." : editId ? "Guardar Posição" : "Adicionar Ativo e Aporte"}
            </button>
          </div>
        </form>
        {aporteAtivoId && (
          <form onSubmit={handleAdicionarAporte} className="p-5 border-t border-emerald-200 bg-emerald-50/60 space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800">{editAporteId ? "Editar aporte" : "Novo aporte"} — {ativos.find(a => a.id === aporteAtivoId)?.ativo}</h3>
              <button type="button" onClick={cancelarEdicaoAporte} className="text-xs text-slate-500">Cancelar</button></div>
            {editAporteId && <p className="text-xs text-slate-600">Se este for o aporte mais antigo, a alteração da data também atualiza a data de início e o cálculo da rentabilidade da posição.</p>}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="text-xs text-slate-600">Data<input type="date" required value={aporteDataForm} onChange={e => setAporteDataForm(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-white"/></label>
              <label className="text-xs text-slate-600">Valor (R$)<input type="number" min="0.01" step="0.01" required value={aporteValorForm} onChange={e => setAporteValorForm(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-white"/></label>
              <label className="text-xs text-slate-600">Quantidade de cotas<input type="number" min="0" step="0.00000001" value={aporteCotasForm} onChange={e => setAporteCotasForm(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-white"/></label>
              <label className="text-xs text-slate-600">Observações<input value={aporteObsForm} onChange={e => setAporteObsForm(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-white"/></label>
            </div>
            <div className="flex justify-end"><button type="submit" disabled={saving} className="rounded-xl bg-emerald-700 text-white px-4 py-2 text-sm font-medium disabled:opacity-50">{saving ? "A guardar..." : editAporteId ? "Guardar alterações" : "Registar aporte"}</button></div>
          </form>
        )}
      </div>

      {/* Seção Cotas de Terceiros (Automação Mensal R$ 50) */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-600" />
                Cotas de Terceiros — Tesouro Selic ({terceiros.length} pessoas)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Atualize o valor da cota Selic e some o aporte mensal de R$ 50,00 para cada um em 1 clique.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500 block">Total Custodiado</span>
              <span className="text-lg font-bold text-amber-700">
                {formatarBRL(resumo.totalTerceiros)}
              </span>
            </div>
          </div>

          {/* Painel de Ação Rápida Mensal */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-amber-50/70 border border-amber-200/80 p-4 rounded-xl items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Valor Unitário Cota Selic (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={cotaSelicInput}
                readOnly={Boolean(cotacaoSelicData)}
                onChange={(e) => setCotaSelicInput(e.target.value)}
                className="w-full rounded-xl border border-amber-300 px-3 py-2 text-sm font-semibold text-slate-900 bg-white read-only:bg-slate-50"
              />
              <p className="mt-1 text-[10px] text-slate-500">
                {cotacaoSelicData
                  ? `PU Base Manhã · referência ${cotacaoSelicData.dataBase}`
                  : erroCotacaoSelic || "Valor manual de contingência; a consultar fonte oficial."}
              </p>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Aporte por Pessoa (R$)
              </label>
              <input
                type="number"
                step="1"
                value={valorAporteMensal}
                onChange={(e) => setValorAporteMensal(e.target.value)}
                className="w-full rounded-xl border border-amber-300 px-3 py-2 text-sm font-semibold text-slate-900 bg-white"
              />
            </div>

            <div className="sm:col-span-5 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={loadingCotacaoSelic || saving}
                onClick={atualizarCotacaoSelic}
                className="flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3 py-2.5 rounded-xl text-xs font-medium transition disabled:opacity-50"
                title="Consultar o PU Base Manhã oficial do Tesouro Selic 2031"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingCotacaoSelic ? "animate-spin" : ""}`} />
                {loadingCotacaoSelic ? "A consultar..." : "Atualizar PU"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleAporteMensalTerceiros}
                className="flex-1 flex items-center justify-center gap-1.5 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition disabled:opacity-50"
              >
                <PlusCircle className="w-4 h-4 shrink-0" />
                + R$ {valorAporteMensal} p/ cada
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleAtualizarCotaTerceiros}
                className="flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3 py-2.5 rounded-xl text-xs font-medium transition disabled:opacity-50"
                title="Atualiza apenas o valor da cota sem somar novo aporte"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Só Cota
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="px-4 py-3">Beneficiário</th>
                <th className="px-4 py-3 text-right">Qtd. Cotas</th>
                <th className="px-4 py-3 text-right">Cota Ref.</th>
                <th className="px-4 py-3 text-right">Saldo Atual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {terceiros.map((t) => {
                const cotaRef = parseFloat(cotaSelicInput.replace(",", ".")) || Number(t.valor_cota_atual);
                const saldo = Number(t.quantidade_cotas) * cotaRef;
                return (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {t.beneficiario}
                      {t.ultimo_aporte_em && (
                        <span className="ml-2 text-[10px] text-slate-400">
                          (aporte: {t.ultimo_aporte_em.split("-").reverse().join("/")})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600">
                      {Number(t.quantidade_cotas).toFixed(6)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatarBRL(cotaRef)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {formatarBRL(saldo)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
