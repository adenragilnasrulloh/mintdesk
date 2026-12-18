// Deterministic triage report builder for MintDesk.
// Pure functions only: same inputs in, same bytes out — no Date.now(),
// no Math.random(), no DOM. The UI (main.js) supplies the timestamp so
// tests and the watch agent can pin it. Downloads happen in main.js via
// Blob + URL.createObjectURL; nothing here touches the network or chain.

const TOOL = "MintDesk";
const THRESHOLDS = "SAFE < 35 · CAUTION 35–69 · DANGEROUS ≥ 70";

/**
 * Normalize the ticket set into the report shape, deterministically.
 * Tickets are sorted (createdAt, then id) so export order never depends
 * on the order tickets happen to sit in localStorage.
 */
function reportTickets(tickets) {
  return [...(tickets || [])]
    .sort(
      (a, b) =>
        String(a.createdAt || "").localeCompare(String(b.createdAt || "")) ||
        String(a.id).localeCompare(String(b.id)),
    )
    .map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      status: t.status,
      verdict: t.verdict ?? null,
      riskScore: t.riskScore ?? null,
      contract: t.contract || "",
      demo: Boolean(t.demo),
    }));
}

function reportChecks(checks) {
  return (checks || []).map((c) => ({
    id: c.id,
    label: c.label,
    status: c.status,
    detail: c.detail,
  }));
}

/**
 * Build the JSON report object (plain object, JSON.stringify-safe).
 * @param {{ result: object|null, tickets: Array, generatedAt: string }} input
 *   `result` is a verifyContract() return value ({ facts, checks, riskScore, verdict }).
 */
export function buildReportJson({ result, tickets, generatedAt }) {
  const report = {
    tool: TOOL,
    generatedAt: generatedAt ?? null,
    verification: null,
    checks: [],
    tickets: reportTickets(tickets),
  };
  if (result && result.facts) {
    const f = result.facts;
    report.verification = {
      address: f.address,
      verdict: result.verdict,
      riskScore: result.riskScore,
      hasCode: Boolean(f.hasCode),
      name: f.name || null,
      symbol: f.symbol || null,
      totalSupply: f.totalSupply ?? null,
      owner: f.owner || null,
      ownerIsContract: Boolean(f.ownerIsContract),
      sourcifyStatus: f.sourcifyStatus || null,
      sourceVerified: Boolean(f.verified),
      riskyFunctions: f.riskyFunctions || [],
    };
    report.checks = reportChecks(result.checks);
  }
  return report;
}

function line(label, value) {
  return `- **${label}:** ${value}`;
}

/**
 * Build the Markdown report (string).
 * Same inputs as buildReportJson; content mirrors it exactly.
 */
export function buildReportMarkdown({ result, tickets, generatedAt }) {
  const out = [];
  out.push(`# ${TOOL} triage report`);
  out.push("");
  out.push(line("Generated", generatedAt ?? "unknown"));
  out.push(line("Scoring", THRESHOLDS));
  out.push("");

  out.push("## Verification");
  out.push("");
  if (result && result.facts) {
    const f = result.facts;
    out.push(line("Contract address", f.address));
    out.push(line("Verdict", `${result.verdict} (risk score ${result.riskScore}/100)`));
    out.push(line("Token", f.name ? `${f.name} (${f.symbol || "?"})` : "unknown"));
    out.push(line("Sourcify", `${f.sourcifyStatus}${f.verified ? " (verified)" : " (NOT verified)"}`));
    out.push("");
    out.push("### Checks");
    out.push("");
    out.push("| Result | Check | Detail |");
    out.push("| --- | --- | --- |");
    for (const c of result.checks || []) {
      out.push(`| ${c.status.toUpperCase()} | ${c.label} | ${String(c.detail).replaceAll("|", "\\|")} |`);
    }
  } else {
    out.push("_No verification result yet._");
  }
  out.push("");

  out.push("## Triage tickets");
  out.push("");
  const ts = reportTickets(tickets);
  if (!ts.length) {
    out.push("_No tickets._");
  } else {
    out.push("| ID | Priority | Status | Title | Verdict | Score | Contract |");
    out.push("| --- | --- | --- | --- | --- | --- | --- |");
    for (const t of ts) {
      const cells = [
        t.id,
        t.priority,
        t.status,
        String(t.title).replaceAll("|", "\\|"),
        t.verdict ?? "—",
        t.riskScore ?? "—",
        t.contract || "—",
      ].map((c) => String(c).replaceAll("|", "\\|"));
      out.push(`| ${cells.join(" | ")} |`);
    }
  }
  out.push("");
  out.push("_Report generated locally by MintDesk from read-only on-chain checks. A SAFE verdict means low risk by these checks, nothing more._");
  return out.join("\n") + "\n";
}

/**
 * Serialize the JSON report deterministically (stable key order, 2-space indent).
 */
export function reportJsonText(input) {
  return JSON.stringify(buildReportJson(input), null, 2) + "\n";
}
