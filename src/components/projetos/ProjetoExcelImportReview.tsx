'use client';

import { useMemo, useState } from 'react';

type Props = {
  projetoCodigo: string;
  existingProject: boolean;
  etapas: string[];
  trabalhos: Array<{ nome: string; aplicavel: boolean }>;
  saving: boolean;
  onCancel: () => void;
  onConfirm: (associacoes: Record<number, string[]>) => void;
};

export default function ProjetoExcelImportReview({ projetoCodigo, existingProject, etapas, trabalhos, saving, onCancel, onConfirm }: Props) {
  const [associacoes, setAssociacoes] = useState<Record<number, string[]>>({});
  const totalAssociacoes = useMemo(() => Object.values(associacoes).reduce((total, fases) => total + fases.length, 0), [associacoes]);
  const semEtapa = trabalhos.filter((_, index) => !(associacoes[index] || []).length).length;

  function toggleEtapa(index: number, etapa: string, checked: boolean) {
    setAssociacoes((current) => {
      const atuais = current[index] || [];
      return { ...current, [index]: checked ? [...atuais, etapa] : atuais.filter((item) => item !== etapa) };
    });
  }

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-slate-950/50 p-4">
      <div className="mx-auto my-6 max-w-4xl rounded-2xl bg-white shadow-2xl">
        <div className="border-b border-slate-300 px-5 py-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-600">Importação Excel · Passo 2 de 2</div>
          <h2 className="mt-1 text-xl font-bold text-slate-900">Associar Trabalhos às Etapas</h2>
          <p className="mt-1 text-sm text-slate-600">Projeto {projetoCodigo}. Seleccione uma ou várias Etapas para cada Trabalho. A mesma linha de Trabalho será criada em todas as Etapas seleccionadas.</p>
          {existingProject && (
            <div className="mt-3 rounded-lg border border-amber-400 bg-amber-100 px-3 py-2 text-sm text-amber-800">
              <strong>Reimportação de projeto existente:</strong> ao confirmar, os Trabalhos e respectivas tarefas, bem como os Registos/Comunicações actuais, serão substituídos pelos dados do Excel. Os responsáveis das Etapas e as aprovações do projeto serão preservados.
            </div>
          )}
        </div>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto p-5">
          {trabalhos.length === 0 ? (
            <div className="rounded-lg border border-slate-300 bg-slate-100 p-4 text-sm text-slate-600">O Excel não contém Trabalhos para associar. Pode continuar com a importação das restantes informações.</div>
          ) : trabalhos.map((trabalho, index) => (
            <section key={index} className="rounded-xl border border-slate-300 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-900">{trabalho.nome}</h3>
                {!trabalho.aplicavel && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">Não aplicável no Excel</span>}
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {etapas.map((etapa) => (
                  <label key={etapa} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-100">
                    <input type="checkbox" checked={(associacoes[index] || []).includes(etapa)} onChange={(event) => toggleEtapa(index, etapa, event.target.checked)} disabled={saving} className="rounded border-slate-400" />
                    <span>{etapa}</span>
                  </label>
                ))}
              </div>
              {!(associacoes[index] || []).length && <p className="mt-2 text-xs text-amber-600">Seleccione pelo menos uma Etapa.</p>}
            </section>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-300 px-5 py-4">
          <div className="text-sm text-slate-600">{totalAssociacoes} associações · {semEtapa} Trabalhos por associar</div>
          <div className="flex gap-2">
            <button type="button" onClick={onCancel} disabled={saving} className="rounded-lg border border-slate-400 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50">Cancelar</button>
            <button type="button" onClick={() => onConfirm(associacoes)} disabled={saving || semEtapa > 0} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'A importar...' : 'Confirmar associações e importar'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
