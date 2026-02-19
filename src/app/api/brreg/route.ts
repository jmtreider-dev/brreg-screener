import { NextRequest, NextResponse } from "next/server";

const BRREG = "https://data.brreg.no/enhetsregisteret/api";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const nace = searchParams.get("nace") || "";
  const page = searchParams.get("page") || "0";
  const size = searchParams.get("size") || "20";

  try {
    const url = `${BRREG}/enheter?naeringskode=${encodeURIComponent(nace)}&size=${size}&page=${page}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: 300 }, // cache 5 min
    });

    if (!res.ok) {
      return NextResponse.json({ error: `BRREG returned ${res.status}` }, { status: res.status });
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
