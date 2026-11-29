import { NextResponse } from "next/server";

export const revalidate = 21600;

export async function GET() {
  try {
    const response = await fetch(
      "https://api.frankfurter.dev/v1/latest?base=EUR&symbols=BRL",
      { next: { revalidate: 21600 } }
    );

    if (!response.ok) {
      throw new Error(`Exchange rate provider returned ${response.status}`);
    }

    const data: {
      amount?: number;
      base?: string;
      date?: string;
      rates?: { BRL?: number };
    } = await response.json();

    const rate = data.rates?.BRL;

    if (!data.date || typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
      throw new Error("Invalid exchange rate response");
    }

    return NextResponse.json(
      {
        base: "EUR",
        quote: "BRL",
        rate,
        date: data.date,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
        },
      }
    );
  } catch (error) {
    console.error("[exchange-rate] Failed to fetch EUR/BRL rate:", error);
    return NextResponse.json(
      { error: "Não foi possível obter a cotação do euro neste momento." },
      { status: 502 }
    );
  }
}
