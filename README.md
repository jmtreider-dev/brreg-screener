# BRREG Screener

Screener for norske selskaper registrert med NACE-kode 70.100, 70.200 og 64.200, med mapping av regnskapsfører/revisor fra Enhetsregisteret.

## Kom i gang

```bash
npm install
npm run dev
```

Åpne [http://localhost:3000](http://localhost:3000)

## Hvordan det fungerer

- Next.js API-routes (`/api/brreg` og `/api/roles`) fungerer som en server-side proxy mot BRREG
- Dette løser CORS-problemet — alle kall til `data.brreg.no` skjer server-side
- Klienten kaller kun egne API-ruter

## Funksjonalitet

- Laster 200 selskaper per NACE-kode (600 totalt, deduplicert)
- Batch-hent roller med "Hent roller"-knappen
- Filter på NACE, regnskapsfører-status og fritekst
- Sortering på alle kolonner
- Klikk på rad for detaljer + regnskapsførerinfo

## Deploye til Vercel

```bash
npx vercel
```

Fungerer uten konfigurasjon — API-routes kjøres som serverless functions.
