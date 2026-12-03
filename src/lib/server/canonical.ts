import { createHash } from "node:crypto";

/** Deterministic JSON: object keys sorted recursively, undefined dropped. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortDeep(value));
}

function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v as Record<string, unknown>).sort()) {
      const val = (v as Record<string, unknown>)[k];
      if (val !== undefined) out[k] = sortDeep(val);
    }
    return out;
  }
  return v;
}

export function sha256Hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

/** Fields that do not change what the customer approves (engine bookkeeping / timestamps). */
const VOLATILE = new Set(["updatedAt", "engineState", "stage", "missing", "needsHuman", "humanReason"]);

/** The part of a ProjectSpec that is "the design" being approved. */
export function specForHash(project: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(project)) if (!VOLATILE.has(k)) out[k] = v;
  return out;
}

export function specHash(project: object): string {
  return sha256Hex(canonicalJson(specForHash(project)));
}

/** Approval record hash: binds the approved spec, version, time and signer name. Deterministic. */
export function approvalHash(input: { project: object; version: string; signedAt: string; signerName: string }): string {
  return sha256Hex(
    canonicalJson({
      spec: specForHash(input.project),
      version: input.version,
      signedAt: input.signedAt,
      signerName: input.signerName.normalize("NFC").trim(),
    }),
  );
}
