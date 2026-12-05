// Runs the static checks + unit tests + production build and records the real outcome of each
// in docs/reports/checks.json (consumed by scripts/build-report.mjs). Exit code = number of failed checks.
// Usage: node scripts/verify-all.mjs
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";

mkdirSync("docs/reports", { recursive: true });
const run = (cmd, args, extraEnv = {}) => {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { encoding: "utf8", env: { ...process.env, ...extraEnv }, maxBuffer: 64 * 1024 * 1024 });
  const out = `${r.stdout || ""}\n${r.stderr || ""}`;
  return { code: r.status ?? 1, out, sec: Math.round((Date.now() - t0) / 1000) };
};
const tail = (s, n = 4) => s.trim().split("\n").filter((l) => l.trim()).slice(-n).join(" ⏎ ").replace(/\u001b\[[0-9;]*m/g, "");

const checks = {};

const lint = run("npx", ["eslint", "."]);
const lintSummary = (lint.out.match(/✖ \d+ problems? \([^)]*\)/) || [])[0];
checks["ESLint"] = { ok: lint.code === 0, detail: `exit ${lint.code} · ${lintSummary || "0 problems"} · ${lint.sec}s` };

const tsc = run("npx", ["tsc", "--noEmit"]);
const tsErrors = (tsc.out.match(/error TS\d+/g) || []).length;
checks["TypeScript (tsc --noEmit, strict)"] = { ok: tsc.code === 0, detail: `exit ${tsc.code} · ${tsErrors} errors · ${tsc.sec}s` };

const unit = run("npx", ["vitest", "run", "--reporter=json", "--outputFile=docs/reports/unit-results.json"]);
let unitDetail = `exit ${unit.code}`;
if (existsSync("docs/reports/unit-results.json")) {
  const u = JSON.parse(readFileSync("docs/reports/unit-results.json", "utf8"));
  unitDetail += ` · ${u.numPassedTests}/${u.numTotalTests} tests in ${u.numTotalTestSuites} suites · failed ${u.numFailedTests}`;
}
checks["Unit tests (Vitest)"] = { ok: unit.code === 0, detail: `${unitDetail} · ${unit.sec}s` };

const build = run("npx", ["next", "build"]);
const routes = (build.out.match(/^[├└┌]\s/gm) || []).length;
const warn = /⚠|warning/i.test(build.out.replace(/Finalizing page optimization/g, ""));
checks["Production build (next build)"] = { ok: build.code === 0, detail: `exit ${build.code} · ${routes} top-level route entries · ${warn ? "with warnings" : "no warnings"} · ${build.sec}s · ${tail(build.out, 1)}` };

writeFileSync("docs/reports/checks.json", JSON.stringify(checks, null, 1));
writeFileSync("docs/reports/build.log", build.out.replace(/\u001b\[[0-9;]*m/g, ""));
for (const [k, v] of Object.entries(checks)) console.log(`${v.ok ? "PASS" : "FAIL"}  ${k} — ${v.detail}`);
process.exit(Object.values(checks).filter((v) => !v.ok).length);
