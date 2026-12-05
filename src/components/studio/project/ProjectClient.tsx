"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Loader2, PenLine, Printer, ShieldCheck, Trash2 } from "lucide-react";
import type { ProjectSpec } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { track } from "@/components/composer/client-lib";
import { approveProjectClient, deleteProjectClient, getProjectToken } from "@/components/forms/project-client";
import { DeliveryNotice, QuoteSlot } from "../QuoteSlot";
import type { LeadDelivery } from "@/components/forms/LeadForm";

function useOwner(id: string) {
  const [owner, setOwner] = useState<boolean | null>(null);
  useEffect(() => {
    // the share token lives only in the creating browser's localStorage
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOwner(!!getProjectToken(id));
  }, [id]);
  return owner;
}

const btn =
  "inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-chalk px-4 text-sm text-iron transition-colors duration-300 hover:border-ink/30 hover:text-ink disabled:opacity-50";

/* ───────── toolbar: print · share · delete ───────── */

export function ProjectToolbar({ id }: { id: string }) {
  const router = useRouter();
  const owner = useOwner(id);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const delRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  // focus management for the destructive confirm: open → the safe "ביטול"; cancel → back to "מחיקת הפרויקט"
  useEffect(() => {
    if (confirm) cancelRef.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      delRef.current?.focus();
    }
  }, [confirm]);

  const copy = async () => {
    const url = window.location.href.split("#")[0];
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt("העתיקו את הקישור:", url);
    }
    setCopied(true);
    track("project_shared", { method: "copy-link" });
    setTimeout(() => setCopied(false), 2200);
  };

  const del = async () => {
    setBusy(true);
    setErr(null);
    const r = await deleteProjectClient(id);
    setBusy(false);
    if (!r.ok) return setErr(r.error ?? "המחיקה נכשלה");
    track("project_deleted");
    router.replace("/studio");
  };

  return (
    <div data-no-print className="flex flex-wrap items-center gap-2">
      <button type="button" className={btn} onClick={() => window.print()}>
        <Printer className="size-4" strokeWidth={1.5} aria-hidden />
        הדפסה / PDF
      </button>
      <button type="button" className={btn} onClick={copy}>
        {copied ? <Check className="size-4 text-amber-deep" aria-hidden /> : <Copy className="size-4" strokeWidth={1.5} aria-hidden />}
        {copied ? "הקישור הועתק" : "העתקת קישור לשיתוף"}
      </button>
      {owner && !confirm && (
        <button ref={delRef} type="button" className={cn(btn, "hover:text-danger")} onClick={() => setConfirm(true)}>
          <Trash2 className="size-4" strokeWidth={1.5} aria-hidden />
          מחיקת הפרויקט
        </button>
      )}
      {owner && confirm && (
        <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-danger/30 bg-chalk py-1 ps-4 pe-1 text-sm text-ink" role="group" aria-label="אישור מחיקה">
          למחוק את הפרויקט וכל הקבצים? אין דרך לשחזר.
          <button type="button" onClick={del} disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-danger px-3 text-chalk">
            {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
            מחיקה
          </button>
          <button
            ref={cancelRef}
            type="button"
            onClick={() => {
              returnFocus.current = true;
              setConfirm(false);
            }}
            className="h-8 rounded-full px-3 text-iron hover:text-ink"
          >
            ביטול
          </button>
        </span>
      )}
      {err && (
        <p role="alert" className="w-full text-sm text-danger">
          {err}
        </p>
      )}
    </div>
  );
}

/* ───────── design approval (local click-to-approve with hash) ───────── */

export interface ApprovalView {
  id: string;
  signerName: string;
  version: string;
  signedAt: string;
  hash: string;
  specHash: string;
}

export function ApprovalPanel({
  projectId,
  specHash,
  approvals,
  disclaimer,
}: {
  projectId: string;
  specHash: string;
  approvals: ApprovalView[];
  disclaimer: string;
}) {
  const owner = useOwner(projectId);
  const router = useRouter();
  const [list, setList] = useState(approvals);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const current = list.find((a) => a.specHash === specHash);
  const version = `v${list.length + 1}·${specHash.slice(0, 8)}`;

  const sign = async () => {
    if (!agree || name.trim().length < 2) {
      setErr(name.trim().length < 2 ? "הזינו שם מלא" : "סמנו את תיבת האישור");
      return;
    }
    setBusy(true);
    setErr(null);
    const r = await approveProjectClient({ projectId, signerName: name.trim(), version, specHash });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    track("design_approved", { version_count: list.length + 1 });
    router.refresh();
    setList((l) => [...l, { id: r.approvalId, signerName: name.trim(), version, signedAt: r.signedAt, hash: r.hash, specHash }]);
  };

  return (
    <div>
      {list.length > 0 && (
        <ul className="mb-5 grid gap-2">
          {list.map((a) => (
            <li key={a.id} className="grid gap-1 rounded-sm border border-line bg-chalk p-4 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <span className="flex items-center gap-2 font-medium text-ink">
                <ShieldCheck className="size-4 text-ok" strokeWidth={1.5} aria-hidden />
                אושר ע״י {a.signerName}
              </span>
              <span className="text-iron sm:text-end">
                <time dateTime={a.signedAt} className="num">
                  {new Date(a.signedAt).toLocaleString("he-IL", { dateStyle: "medium", timeStyle: "short" })}
                </time>{" "}
                · גרסה <span className="num">{a.version}</span>
              </span>
              <span className="text-xs text-steel sm:col-span-2">
                חותמת (SHA-256): <span className="num break-all">{a.hash}</span>
                {a.specHash !== specHash && <span className="ms-2 text-warn">· המפרט השתנה מאז אישור זה</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      {owner === false && !current && (
        <p className="text-sm leading-relaxed text-iron">
          את אישור העיצוב אפשר לבצע מהדפדפן שבו נוצר הפרויקט. קיבלתם קישור משותף? בקשו מיוצר הפרויקט לאשר, או פנו לצוות מאגרית.
        </p>
      )}

      {owner && !current && (
        <div data-no-print className="grid gap-4 rounded-sm border border-line bg-chalk p-5">
          <label className="flex items-start gap-3 text-sm leading-relaxed text-ink">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-1 size-4 shrink-0 accent-[var(--color-amber-deep)]"
            />
            קראתי ואני מאשר/ת את הגרסה <span className="num">{version}</span> של המפרט וההדמיה הרעיונית כבסיס להמשך (הצעת מחיר והכנת סקיצה לאישור). אין באישור זה התחייבות לתשלום.
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid flex-1 gap-1.5 text-[0.8125rem] text-iron">
              שם מלא
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                maxLength={80}
                className="h-11 min-w-[14rem] rounded-sm border border-line bg-paper px-3 text-base text-ink outline-none focus:border-ink/40"
              />
            </label>
            <button
              type="button"
              onClick={sign}
              disabled={busy}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-sm font-medium text-chalk transition-colors hover:bg-graphite disabled:opacity-60"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <PenLine className="size-4" strokeWidth={1.5} aria-hidden />}
              אישור וחתימה
            </button>
          </div>
          {err && (
            <p role="alert" className="text-sm text-danger">
              {err}
            </p>
          )}
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-steel">{disclaimer}</p>
    </div>
  );
}

/* ───────── quote request / email me the summary ───────── */

export function ProjectQuote({ project }: { project: ProjectSpec }) {
  const [done, setDone] = useState<LeadDelivery | null>(null);
  useEffect(() => {
    track("quote_form_viewed", { where: "project-page" });
  }, []);
  if (done) return <DeliveryNotice delivery={done} project={project} projectUrl={`/project/${project.id}`} tone="day" focusOnMount />;
  return (
    <QuoteSlot
      project={project}
      tone="day"
      title="בקשת הצעת מחיר · שליחת הסיכום למייל"
      intro="השאירו פרטים — הסיכום יישלח לצוות מאגרית. ללא התחייבות; המחיר נקבע רק אחרי בדיקה של איש מקצוע."
      onSubmitted={(r) => {
        setDone(r.delivery);
        track("quote_requested", { delivery: r.delivery, where: "project-page" });
      }}
    />
  );
}
