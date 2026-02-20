import { NextRequest, NextResponse } from "next/server";

const BRREG = "https://data.brreg.no/enhetsregisteret/api";
const PAGE_SIZE = 100;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const nace = searchParams.get("nace") || "";

  try {
    const all: any[] = [];
    let page = 0;
    let totalPages = 1;

    while (page < totalPages) {
      const url = `${BRREG}/enheter?naeringskode=${encodeURIComponent(nace)}&size=${PAGE_SIZE}&page=${page}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) break;
      const data = await res.json();
      const entities = data._embedded?.enheter || [];
      all.push(...entities);
      totalPages = data.page?.totalPages ?? 1;
      page++;
      if (entities.length < PAGE_SIZE) break;
    }

    return NextResponse.json({ enheter: all, total: all.length });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
