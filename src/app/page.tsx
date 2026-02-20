"use client";

import { useState, useCallback, useRef } from "react";

const NACE_CODES = ["70.200", "70.100", "64.200"];
const NACE_LABELS: Record<string, string> = {
  "70.200": "Rådgivning",
  "70.100": "Holdingselskaper",
  "64.200": "Investeringsselskaper",
};
const ROLE_CONCURRENCY = 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Company {
  organisasjonsnummer: string;
  navn: string;
  _nace: string;
  antallAnsatte?: number;
  harRegistrertAntallAnsatte?: boolean;
  stiftelsesdato?: string;
  sisteInnsendteAarsregnskap?: string;
  registrertIMvaregisteret?: boolean;
  organisasjonsform?: { kode: string; beskrivelse: string };
  forretningsadresse?: { adresse?: string[]; postnummer?: string; poststed?: string };
}

interface RoleInfo {
  status: "loading" | "yes" | "no";
  accountants: { navn: string; type: string }[];
}

async function fetchAllForNace(nace: string): Promise<Company[]> {
  const res = await fetch(`/api/brreg?nace=${encodeURIComponent(nace)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} — ${nace}`);
  const data = await res.json();
  const companies = (data.enheter || []) as Company[];
  companies.forEach((c) => { c._nace = nace; });
  return companies;
}

async function fetchRoles(orgnr: string) {
  const res = await fetch(`/api/roles?orgnr=${orgnr}`);
  if (!res.ok) return null;
  return res.json();
}

function hasAccountant(d: any): boolean {
  if (!d?.rollegrupper) return false;
  for (const g of d.rollegrupper)
    for (const r of g.roller || [])
      if (["REGN", "REVI"].includes((r.type?.kode || "").toUpperCase())) return true;
  return false;
}

function getAccountants(d: any): { navn: string; type: string }[] {
  const out: { navn: string; type: string }[] = [];
  if (!d?.rollegrupper) return out;
  for (const g of d.rollegrupper)
    for (const r of g.roller || []) {
      if (!["REGN", "REVI"].includes((r.type?.kode || "").toUpperCase())) continue;
      const navn =
        r.enhet?.navn ||
        (r.person ? [r.person.navn?.fornavn, r.person.navn?.etternavn].filter(Boolean).join(" ") : null);
      if (navn) out.push({ navn, type: r.type?.beskrivelse });
    }
  return out;
}

const num = (n?: number) => (n != null ? Number(n).toLocaleString("no-NO") : "–");

function Pill({ status }: { status?: string }) {
  if (status === "yes") return <span style={{ background: "#0a2a0a", color: "#4ade80", border: "1px solid #1a4a1a", borderRadius: 4, padding: "2px 8px", fontSize: "0.68rem", fontWeight: 600 }}>✓ Ja</span>;
  if (status === "no") return <span style={{ color: "#3a3a3a", fontSize: "0.7rem" }}>Nei</span>;
  if (status === "loading") return <span style={{ color: "#f5c842", fontSize: "0.7rem" }}>…</span>;
  return <span style={{ color: "#252525", fontSize: "0.7rem" }}>–</span>;
}

function AccountantChart({ roles }: { roles: Record<string, RoleInfo> }) {
  const counts: Record<string, number> = {};
  Object.values(roles).forEach((r) => {
    if (r.status !== "yes") return;
    r.accountants.forEach((a) => {
      counts[a.navn] = (counts[a.navn] || 0) + 1;
    });
  });

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 30);

  if (sorted.length === 0) {
    return (
      <div style={{ padding: "4rem", textAlign: "center", color: "#333", fontSize: "0.8rem" }}>
        Ingen roller lastet ennå — hent roller fra tabellen først, bytt så til denne visningen.
      </div>
    );
  }

  const max = sorted[0][1];
  const withAcc = Object.values(roles).filter((r) => r.status === "yes").length;

  return (
    <div style={{ padding: "28px 28px", overflowY: "auto", maxHeight: "calc(100vh - 120px)" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ color: "#ccc", fontSize: "0.9rem", fontWeight: 600, marginBottom: 4 }}>
          Topp {sorted.length} regnskapsførere / revisorer
        </div>
        <div style={{ color: "#333", fontSize: "0.68rem" }}>
          Basert på {withAcc} selskaper med registrert regnskapsfører eller revisor
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
        {sorted.map(([navn, count], i) => (
          <div key={navn} style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 24, textAlign: "right", color: i < 3 ? "#f5c842" : "#2a2a2a", fontSize: "0.65rem", fontWeight: 600, flexShrink: 0 }}>
              {i + 1}
            </div>
            <div style={{ width: 260, fontSize: "0.76rem", color: i === 0 ? "#eee" : i < 5 ? "#aaa" : "#666", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flexShrink: 0 }}>
              {navn}
            </div>
            <div style={{ flex: 1, height: 20, background: "#111", borderRadius: 3, overflow: "hidden", position: "relative" }}>
              <div style={{
                width: `${(count / max) * 100}%`,
                height: "100%",
                background: i === 0 ? "#f5c842" : i === 1 ? "#c8a830" : i === 2 ? "#9a7e24" : i < 10 ? "#4a4a2a" : "#2a2a2a",
                borderRadius: 3,
                minWidth: 2,
              }} />
            </div>
            <div style={{ width: 36, textAlign: "right", color: i < 3 ? "#f5c842" : "#555", fontSize: "0.76rem", fontWeight: i < 3 ? 600 : 400, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
              {count}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Screener() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [roles, setRoles] = useState<Record<string, RoleInfo>>({});
  const [busy, setBusy] = useState(false);
  const [busyRoles, setBusyRoles] = useState(false);
  const [prog, setProg] = useState({ done: 0, total: 0, phase: "" });
  const [errs, setErrs] = useState<string[]>([]);
  const [fNace, setFNace] = useState("all");
  const [fAcc, setFAcc] = useState("all");
  const [fText, setFText] = useState("");
  const [sort, setSort] = useState({ col: "navn", dir: "asc" });
  const [exp, setExp] = useState<string | null>(null);
  const [view, setView] = useState<"table" | "chart">("table");
  const abort = useRef(false);

  const load = useCallback(async () => {
    setBusy(true); setCompanies([]); setRoles({}); setErrs([]);
    abort.current = false;
    setProg({ done: 0, total: NACE_CODES.length, phase: "Laster selskaper…" });
    const all: Company[] = [];
    const errors: string[] = [];
    let done = 0;

    for (const nace of NACE_CODES) {
      if (abort.current) break;
      setProg({ done, total: NACE_CODES.length, phase: `Henter ${nace}…` });
      try {
        const page = await fetchAllForNace(nace);
        all.push(...page);
      } catch (e: any) {
        errors.push(e.message);
      }
      done++;
      setProg({ done, total: NACE_CODES.length, phase: done === NACE_CODES.length ? "" : `Henter neste…` });
    }

    const seen = new Set<string>();
    setCompanies(all.filter((c) => seen.has(c.organisasjonsnummer) ? false : (seen.add(c.organisasjonsnummer), true)));
    setErrs(errors);
    setProg({ done: NACE_CODES.length, total: NACE_CODES.length, phase: "" });
    setBusy(false);
  }, []);

  const loadRoles = useCallback(async (list: Company[]) => {
    setBusyRoles(true);
    abort.current = false;
    const orgnrs = list.map((c) => c.organisasjonsnummer).filter((o) => !roles[o]);
    if (!orgnrs.length) { setBusyRoles(false); return; }
    setProg({ done: 0, total: orgnrs.length, phase: "Henter roller…" });
    setRoles((p) => {
      const n = { ...p };
      orgnrs.forEach((o) => { n[o] = { status: "loading", accountants: [] }; });
      return n;
    });

    let done = 0;
    for (let i = 0; i < orgnrs.length; i += ROLE_CONCURRENCY) {
      if (abort.current) break;
      await Promise.all(
        orgnrs.slice(i, i + ROLE_CONCURRENCY).map(async (o) => {
          try {
            const d = await fetchRoles(o);
            setRoles((p) => ({ ...p, [o]: { status: hasAccountant(d) ? "yes" : "no", accountants: getAccountants(d) } }));
          } catch {
            setRoles((p) => ({ ...p, [o]: { status: "no", accountants: [] } }));
          }
        })
      );
      done += Math.min(ROLE_CONCURRENCY, orgnrs.length - i);
      setProg({ done, total: orgnrs.length, phase: "Henter roller…" });
      await sleep(40);
    }
    setProg({ done: 0, total: 0, phase: "" });
    setBusyRoles(false);
  }, [roles]);

  const toggleSort = (col: string) =>
    setSort((s) => ({ col, dir: s.col === col && s.dir === "asc" ? "desc" : "asc" }));

  const filtered = companies
    .filter((c) => fNace === "all" || c._nace === fNace)
    .filter((c) => {
      const r = roles[c.organisasjonsnummer];
      if (fAcc === "yes") return r?.status === "yes";
      if (fAcc === "no") return r?.status === "no";
      if (fAcc === "unknown") return !r;
      return true;
    })
    .filter((c) => {
      if (!fText) return true;
      const q = fText.toLowerCase();
      return (c.navn || "").toLowerCase().includes(q) ||
        (c.organisasjonsnummer || "").includes(q) ||
        (c.forretningsadresse?.poststed || "").toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const { col, dir } = sort;
      let va: any, vb: any;
      if (col === "navn") { va = a.navn || ""; vb = b.navn || ""; }
      else if (col === "orgnr") { va = a.organisasjonsnummer; vb = b.organisasjonsnummer; }
      else if (col === "ansatte") { va = a.antallAnsatte ?? -1; vb = b.antallAnsatte ?? -1; }
      else if (col === "nace") { va = a._nace; vb = b._nace; }
      else if (col === "sted") { va = a.forretningsadresse?.poststed || ""; vb = b.forretningsadresse?.poststed || ""; }
      else if (col === "acc") {
        va = roles[a.organisasjonsnummer]?.status === "yes" ? 0 : 1;
        vb = roles[b.organisasjonsnummer]?.status === "yes" ? 0 : 1;
      }
      if (typeof va === "string") return dir === "asc" ? va.localeCompare(vb, "no") : vb.localeCompare(va, "no");
      return dir === "asc" ? va - vb : vb - va;
    });

  const checked = Object.values(roles).filter((r) => r.status !== "loading").length;
  const withAcc = Object.values(roles).filter((r) => r.status === "yes").length;
  const pct = prog.total > 0 ? Math.round((prog.done / prog.total) * 100) : 0;
  const unchecked = filtered.filter((c) => !roles[c.organisasjonsnummer]).length;

  const TH = ({ col, children }: { col: string; children: React.ReactNode }) => (
    <th onClick={() => toggleSort(col)} style={{ padding: "8px 12px", fontSize: "0.62rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.12em", color: "#4a4a4a", cursor: "pointer", userSelect: "none", whiteSpace: "nowrap", borderBottom: "1px solid #1c1c1c", background: "#0d0d0d", textAlign: "left" }}>
      {children}
      <span style={{ marginLeft: 4, color: sort.col === col ? "#f5c842" : "#222" }}>
        {sort.col === col ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
      </span>
    </th>
  );

  const inp: React.CSSProperties = { background: "#161616", border: "1px solid #232323", borderRadius: 5, padding: "5px 10px", color: "#bbb", fontSize: "0.74rem", fontFamily: "inherit" };
  const btn = (extra: React.CSSProperties = {}): React.CSSProperties => ({ background: "#161616", border: "1px solid #232323", borderRadius: 6, padding: "7px 14px", fontSize: "0.74rem", cursor: "pointer", fontFamily: "inherit", color: "#aaa", ...extra });

  return (
    <div style={{ minHeight: "100vh", fontSize: "0.82rem" }}>
      {/* Header */}
      <div style={{ background: "#111", borderBottom: "1px solid #1c1c1c", padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <span style={{ fontWeight: 600, color: "#eee", fontSize: "0.95rem" }}>BRREG Screener</span>
          <span style={{ color: "#2e2e2e", fontSize: "0.68rem", marginLeft: 10 }}>70.100 · 70.200 · 64.200</span>
          {companies.length > 0 && (
            <div style={{ color: "#383838", fontSize: "0.66rem", marginTop: 2 }}>
              {companies.length} selskaper · {checked} sjekket · {withAcc} har regnskapsfører
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {companies.length > 0 && (
            <div style={{ display: "flex", border: "1px solid #232323", borderRadius: 6, overflow: "hidden" }}>
              <button onClick={() => setView("table")} style={{ ...btn(), borderRadius: 0, border: "none", borderRight: "1px solid #232323", color: view === "table" ? "#f5c842" : "#555", background: view === "table" ? "#1e1e1e" : "#161616" }}>
                Tabell
              </button>
              <button onClick={() => setView("chart")} style={{ ...btn(), borderRadius: 0, border: "none", color: view === "chart" ? "#f5c842" : "#555", background: view === "chart" ? "#1e1e1e" : "#161616" }}>
                Topp 30
              </button>
            </div>
          )}
          {!busy && companies.length === 0 && (
            <button onClick={load} style={{ ...btn(), background: "#efefef", color: "#0a0a0a", fontWeight: 600, border: "none" }}>
              Last inn alle selskaper
            </button>
          )}
          {!busy && !busyRoles && unchecked > 0 && (
            <button onClick={() => loadRoles(filtered)} style={btn({ color: "#f5c842" })}>
              Hent roller ({unchecked})
            </button>
          )}
          {!busy && companies.length > 0 && (
            <button onClick={() => { setCompanies([]); setRoles({}); setErrs([]); }} style={btn({ color: "#555" })}>
              Reset
            </button>
          )}
          {(busy || busyRoles) && (
            <button onClick={() => { abort.current = true; }} style={btn({ color: "#ef4444", borderColor: "#2a0000" })}>
              Avbryt
            </button>
          )}
        </div>
      </div>

      {/* Progress */}
      {prog.total > 0 && (
        <div style={{ background: "#0d0d0d", borderBottom: "1px solid #181818", padding: "7px 18px", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ color: "#444", fontSize: "0.66rem", minWidth: 200 }}>{prog.phase} {pct}%</span>
          <div style={{ flex: 1, height: 2, background: "#1c1c1c", borderRadius: 1 }}>
            <div style={{ width: `${pct}%`, height: "100%", background: "#f5c842", transition: "width 0.15s" }} />
          </div>
          <span style={{ color: "#333", fontSize: "0.66rem" }}>{prog.done}/{prog.total}</span>
        </div>
      )}

      {/* Errors */}
      {errs.length > 0 && (
        <div style={{ margin: "10px 14px", background: "#120000", border: "1px solid #2a0000", borderRadius: 6, padding: "10px 14px" }}>
          {errs.map((e, i) => <div key={i} style={{ color: "#772222", fontSize: "0.7rem" }}>{e}</div>)}
        </div>
      )}

      {/* Chart */}
      {view === "chart" && companies.length > 0 && <AccountantChart roles={roles} />}

      {/* Table */}
      {view === "table" && companies.length > 0 && (
        <>
          <div style={{ background: "#0d0d0d", borderBottom: "1px solid #171717", padding: "9px 18px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input type="text" value={fText} onChange={(e) => setFText(e.target.value)} placeholder="Søk navn / orgnr / sted…" style={{ ...inp, width: 210 }} />
            <select value={fNace} onChange={(e) => setFNace(e.target.value)} style={inp}>
              <option value="all">Alle NACE</option>
              {NACE_CODES.map((n) => <option key={n} value={n}>{n} – {NACE_LABELS[n]}</option>)}
            </select>
            <select value={fAcc} onChange={(e) => setFAcc(e.target.value)} style={inp}>
              <option value="all">Alle selskaper</option>
              <option value="yes">✓ Har regnskapsfører/revisor</option>
              <option value="no">✗ Ingen registrert</option>
              <option value="unknown">? Ikke sjekket</option>
            </select>
            <span style={{ color: "#2a2a2a", fontSize: "0.68rem", marginLeft: "auto" }}>{filtered.length} treff</span>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
              <thead>
                <tr>
                  <TH col="navn">Navn</TH>
                  <TH col="orgnr">Org.nr</TH>
                  <TH col="nace">NACE</TH>
                  <TH col="sted">Sted</TH>
                  <TH col="ansatte">Ansatte</TH>
                  <TH col="acc">Regnskapsfører</TH>
                  <th style={{ background: "#0d0d0d", borderBottom: "1px solid #1c1c1c", width: 28 }} />
                </tr>
              </thead>
              <tbody>
                {filtered.flatMap((c) => {
                  const o = c.organisasjonsnummer;
                  const r = roles[o];
                  const open = exp === o;
                  return [
                    <tr key={o} style={{ borderBottom: "1px solid #131313", cursor: "pointer" }}
                      onClick={() => setExp(open ? null : o)}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "#111"; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ""; }}
                    >
                      <td style={{ padding: "8px 12px", color: "#ddd", maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.navn}</td>
                      <td style={{ padding: "8px 12px", color: "#3e3e3e", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{o}</td>
                      <td style={{ padding: "8px 12px" }}>
                        <span style={{ background: "#141414", border: "1px solid #1e1e1e", borderRadius: 3, padding: "2px 6px", color: "#484848", fontSize: "0.66rem" }}>{c._nace}</span>
                      </td>
                      <td style={{ padding: "8px 12px", color: "#484848" }}>{c.forretningsadresse?.poststed || "–"}</td>
                      <td style={{ padding: "8px 12px", color: "#484848", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                        {c.harRegistrertAntallAnsatte ? num(c.antallAnsatte) : "–"}
                      </td>
                      <td style={{ padding: "8px 12px" }}><Pill status={r?.status} /></td>
                      <td style={{ padding: "8px 12px", color: "#222", fontSize: "0.6rem", textAlign: "right" }}>{open ? "▲" : "▼"}</td>
                    </tr>,
                    open && (
                      <tr key={`${o}-d`} style={{ background: "#0d0d0d", borderBottom: "1px solid #181818" }}>
                        <td colSpan={7} style={{ padding: "14px 18px" }}>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(175px,1fr))", gap: 12, marginBottom: 12 }}>
                            {([
                              ["Org.form", c.organisasjonsform?.beskrivelse],
                              ["Adresse", [c.forretningsadresse?.adresse?.[0], c.forretningsadresse?.postnummer, c.forretningsadresse?.poststed].filter(Boolean).join(" ")],
                              ["Stiftet", c.stiftelsesdato],
                              ["Siste regnskap", c.sisteInnsendteAarsregnskap],
                              ["MVA", c.registrertIMvaregisteret ? "Registrert" : "Ikke registrert"],
                            ] as [string, string | undefined][]).map(([l, v]) => v ? (
                              <div key={l}>
                                <div style={{ color: "#2e2e2e", fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 2 }}>{l}</div>
                                <div style={{ color: "#777", fontSize: "0.74rem" }}>{v}</div>
                              </div>
                            ) : null)}
                          </div>
                          {r?.status === "yes" && r.accountants.length > 0 && (
                            <div>
                              <div style={{ color: "#2e2e2e", fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Regnskapsfører / Revisor</div>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                                {r.accountants.map((a, i) => (
                                  <span key={i} style={{ background: "#0a240a", border: "1px solid #1a3a1a", borderRadius: 4, padding: "5px 12px", color: "#4ade80", fontSize: "0.74rem" }}>
                                    {a.navn} <span style={{ color: "#264826" }}>· {a.type}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {!r && (
                            <button onClick={async (e) => {
                              e.stopPropagation();
                              setRoles((p) => ({ ...p, [o]: { status: "loading", accountants: [] } }));
                              try {
                                const d = await fetchRoles(o);
                                setRoles((p) => ({ ...p, [o]: { status: hasAccountant(d) ? "yes" : "no", accountants: getAccountants(d) } }));
                              } catch {
                                setRoles((p) => ({ ...p, [o]: { status: "no", accountants: [] } }));
                              }
                            }} style={btn({ color: "#f5c842", marginTop: 4 })}>
                              Hent roller
                            </button>
                          )}
                          {r?.status === "no" && <div style={{ color: "#2a2a2a", fontSize: "0.74rem" }}>Ingen regnskapsfører/revisor registrert.</div>}
                        </td>
                      </tr>
                    ),
                  ].filter(Boolean) as React.ReactNode[];
                })}
              </tbody>
            </table>
            {filtered.length === 0 && <div style={{ textAlign: "center", padding: "3rem", color: "#222" }}>Ingen treff</div>}
          </div>
        </>
      )}

      {/* Empty state */}
      {companies.length === 0 && !busy && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "5rem 2rem", textAlign: "center" }}>
          <div style={{ fontSize: "2.5rem", opacity: 0.06, marginBottom: 16 }}>⊞</div>
          <div style={{ color: "#2a2a2a", fontSize: "0.78rem", marginBottom: 6 }}>Henter alle selskaper per NACE-kode</div>
          <div style={{ color: "#1e1e1e", fontSize: "0.68rem", marginBottom: 26 }}>NACE 70.100 · 70.200 · 64.200</div>
          <button onClick={load} style={{ background: "#efefef", color: "#0a0a0a", border: "none", borderRadius: 6, padding: "10px 26px", fontWeight: 600, cursor: "pointer", fontSize: "0.84rem", fontFamily: "inherit" }}>
            Last inn alle selskaper
          </button>
        </div>
      )}
    </div>
  );
}
