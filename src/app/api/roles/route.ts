import { NextRequest, NextResponse } from "next/server";

const BRREG = "https://data.brreg.no/enhetsregisteret/api";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const orgnr = searchParams.get("orgnr") || "";

  if (!orgnr || !/^\d{9}$/.test(orgnr)) {
    return NextResponse.json({ error: "Invalid orgnr" }, { status: 400 });
  }

  try {
    const url = `${BRREG}/enheter/${orgnr}/roller`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: 300 },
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
