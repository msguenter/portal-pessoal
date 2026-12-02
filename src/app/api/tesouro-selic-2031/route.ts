import { NextResponse } from "next/server";

export const revalidate = 3600;

const DATASET_API =
  "https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=taxas-dos-titulos-ofertados-pelo-tesouro-direto";
const MATURITY_DATE = "01/03/2031";

function parseCsvRow(line: string): string[] {
  const values: string[] = [];
  const pattern = /(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    values.push((match[1] ?? match[2] ?? "").replace(/""/g, '"').trim());
  }

  return values;
}

function parseBrazilianNumber(value: string): number {
  const normalized = value.replace(/\./g, "").replace(",", ".").trim();
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function parseDate(value: string): number {
  const [day, month, year] = value.split("/");
  return Date.UTC(Number(year), Number(month) - 1, Number(day));
}

export async function GET() {
  try {
    const metadataResponse = await fetch(DATASET_API, {
      next: { revalidate: 3600 },
      headers: { Accept: "application/json" },
    });

    if (!metadataResponse.ok) {
      throw new Error(`Tesouro Transparente metadata returned ${metadataResponse.status}`);
    }

    const metadata = await metadataResponse.json();
    const resource = metadata?.result?.resources?.find(
      (item: { format?: string; name?: string; url?: string }) =>
        item.format?.toUpperCase() === "CSV" &&
        item.name?.toLowerCase().includes("taxas dos títulos")
    );

    if (!resource?.url) {
      throw new Error("CSV oficial de preços do Tesouro Direto não encontrado.");
    }

    const csvResponse = await fetch(resource.url, {
      next: { revalidate: 3600 },
      headers: { Accept: "text/csv" },
    });

    if (!csvResponse.ok) {
      throw new Error(`Tesouro Transparente CSV returned ${csvResponse.status}`);
    }

    const csv = await csvResponse.text();
    const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) throw new Error("O CSV oficial não contém dados.");

    const headers = parseCsvRow(lines[0]);
    const indexes = {
      title: headers.indexOf("Tipo Titulo"),
      maturity: headers.indexOf("Data Vencimento"),
      baseDate: headers.indexOf("Data Base"),
      basePu: headers.indexOf("PU Base Manha"),
    };

    if (Object.values(indexes).some((index) => index < 0)) {
      throw new Error("O formato do CSV oficial foi alterado.");
    }

    let latest:
      | { dataBase: string; pu: number; timestamp: number }
      | undefined;

    for (let index = 1; index < lines.length; index += 1) {
      const row = parseCsvRow(lines[index]);
      if (
        row[indexes.title]?.toLowerCase() !== "tesouro selic" ||
        row[indexes.maturity] !== MATURITY_DATE
      ) {
        continue;
      }

      const pu = parseBrazilianNumber(row[indexes.basePu]);
      const dataBase = row[indexes.baseDate];
      const timestamp = parseDate(dataBase);

      if (!Number.isFinite(pu) || pu <= 0 || !Number.isFinite(timestamp)) continue;
      if (!latest || timestamp > latest.timestamp) {
        latest = { dataBase, pu, timestamp };
      }
    }

    if (!latest) {
      throw new Error("Não foi encontrado PU Base Manhã para o Tesouro Selic 2031.");
    }

    return NextResponse.json(
      {
        title: "Tesouro Selic",
        maturity: MATURITY_DATE,
        vencimento: MATURITY_DATE,
        dataBase: latest.dataBase,
        pu: latest.pu,
        priceType: "PU Base Manhã",
        source: "Tesouro Transparente — Tesouro Nacional",
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch (error) {
    console.error("[tesouro-selic-2031] Failed to fetch official PU:", error);
    return NextResponse.json(
      { error: "Não foi possível obter o PU oficial do Tesouro Selic 2031." },
      { status: 502 }
    );
  }
}
