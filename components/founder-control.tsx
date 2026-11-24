"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Crown, RefreshCw, Save, ShieldAlert } from "lucide-react";
import type { ManagedBusiness } from "@/lib/types";
import type { PlanId } from "@/lib/plans";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { useApp } from "@/lib/store";
import { now, uid } from "@/lib/utils";
import { Badge, Button, Card, Select } from "./ui";

type Row = ManagedBusiness & { createdBy?: string; subscription_expires_at?: string | null; subscription_exempt?: boolean };
type Draft = { plan: PlanId; status: "active" | "revoked"; subscription_expires_at?: string | null; trial?: boolean };

export function FounderControl({ currentBusinessId }: { currentBusinessId?: string }) {
  const { data, setData } = useApp();
  const fallback = useMemo<Row[]>(
    () => [
      {
        id: currentBusinessId || "current",
        name: data.business.name,
        owner: data.business.email,
        plan: data.business.plan,
        status: "active",
        createdAt: now(),
      },
    ],
    [currentBusinessId, data.business.email, data.business.name, data.business.plan],
  );
  const [rows, setRows] = useState<Row[]>(fallback);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setRows(fallback);
      setDrafts(Object.fromEntries(fallback.map((row) => [row.id, { plan: row.plan, status: row.status, subscription_expires_at: row.subscription_expires_at }])));
      setLoading(false);
      return;
    }
    const { data: businesses, error: businessError } = await supabase
      .from("nilestock_businesses")
      .select("id,name,plan,status,created_at,created_by,subscription_expires_at,subscription_exempt")
      .order("created_at", { ascending: false });
    if (businessError) {
      setError(businessError.message);
      setRows(fallback);
      setLoading(false);
      return;
    }
    const ownerIds = [...new Set((businesses || []).map((business) => business.created_by))];
    const { data: profiles } = ownerIds.length
      ? await supabase.from("nilestock_profiles").select("id,email").in("id", ownerIds)
      : { data: [] as { id: string; email: string }[] };
    const owners = new Map((profiles || []).map((profile) => [profile.id, profile.email]));
    const nextRows: Row[] = (businesses || []).map((business) => ({
      id: business.id,
      name: business.name,
      owner: owners.get(business.created_by) || "Owner account",
      plan: business.plan as PlanId,
      status: business.status as "active" | "revoked",
      createdAt: business.created_at,
      createdBy: business.created_by,
      subscription_expires_at: business.subscription_expires_at,
      subscription_exempt: business.subscription_exempt,
    }));
    setRows(nextRows.length ? nextRows : fallback);
    setDrafts(
      Object.fromEntries(
        (nextRows.length ? nextRows : fallback).map((row) => [
          row.id,
          { plan: row.plan, status: row.status, subscription_expires_at: row.subscription_expires_at },
        ]),
      ),
    );
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // The founder view intentionally refreshes only when the current business changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBusinessId]);

  const save = async (row: Row) => {
    const draft = drafts[row.id] || { plan: row.plan, status: row.status, subscription_expires_at: row.subscription_expires_at };
    setSaving(row.id);
    setError("");
    setMessage("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !row.createdBy) {
      setError("Connect to the internet and refresh accounts before granting access.");
      setSaving(null);
      return;
    }
    if (draft.trial && (row.subscription_exempt || row.status !== "active" || draft.status !== "active" || (row.plan !== "free" && Date.parse(row.subscription_expires_at || "") > Date.now() + 7 * 86400000))) {
      setError("This account is not eligible for a seven-day trial. Existing longer paid access is preserved.");
      setSaving(null);
      return;
    }
    const expiry = draft.trial ? new Date(Date.now() + 7 * 86400000).toISOString() : draft.subscription_expires_at;
    const { data: saved, error: updateError } = await supabase
      .from("nilestock_businesses")
      .update({ plan: draft.plan, status: draft.status, subscription_expires_at: expiry, updated_at: new Date().toISOString() })
      .eq("id", row.id)
      .select("plan,status,subscription_expires_at")
      .single();
    if (updateError || !saved) {
      setError(updateError?.message || "Access could not be verified.");
      setSaving(null);
      return;
    }
    const verified: Draft = { plan: saved.plan as PlanId, status: saved.status as Draft["status"], subscription_expires_at: saved.subscription_expires_at };
    setDrafts(current => ({ ...current, [row.id]: verified }));
    setRows((current) => current.map((item) => (item.id === row.id ? { ...item, ...verified } : item)));
    setData((current) => ({
      ...current,
      business:
        row.id === currentBusinessId || row.id === "current"
          ? { ...current.business, plan: verified.plan }
          : current.business,
      managedBusinesses: rows.map((item) =>
        item.id === row.id ? { ...item, ...verified } : item,
      ),
      audit: [
        {
          id: uid(),
          actor: "Founder",
          action: "Business access saved",
          record: `${row.name} • ${draft.plan} • ${draft.status}`,
          createdAt: now(),
        },
        ...current.audit,
      ],
    }));
    setMessage(draft.trial ? `${row.name} has 7 days of free Pro access, until ${new Date(saved.subscription_expires_at).toLocaleString("en-UG", { timeZone: "Africa/Kampala" })} (EAT). Then automatically returns to Free.` : `${row.name} now has ${verified.plan.toUpperCase()} access.`);
    setSaving(null);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-[radial-gradient(circle_at_85%_0%,rgba(255,193,73,.25),transparent_34%),linear-gradient(120deg,#101c18,#173c35_55%,#2e435f)] p-7 text-white shadow-[0_24px_70px_rgba(10,40,32,.2)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Crown className="text-amber-300" />
            <h2 className="mt-3 text-2xl font-semibold">Founder Control</h2>
            <p className="mt-1 text-sm text-white/60">Grant plans, save access and revoke businesses from the authoritative database.</p>
          </div>
          <Button
            variant="ghost"
            className="border border-white/25 bg-white/10 text-white hover:bg-white/20 dark:hover:bg-white/20"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh accounts
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <FounderMetric label="Businesses" value={rows.length} />
        <FounderMetric label="Active" value={rows.filter((row) => (drafts[row.id]?.status || row.status) === "active").length} />
        <FounderMetric label="Pro" value={rows.filter((row) => (drafts[row.id]?.plan || row.plan) === "pro").length} />
      </div>
      {error ? (
        <p className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/45 dark:text-red-200">
          <ShieldAlert size={16} /> {error}
        </p>
      ) : null}
      {message ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/45 dark:text-emerald-200">
          <Check size={16} /> {message}
        </p>
      ) : null}
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr>
              {["Business", "Owner", "Plan", "Status", "Subscription expiry", "Save access"].map((label) => (
                <th className="px-4 py-3 text-xs text-muted" key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const draft = drafts[row.id] || { plan: row.plan, status: row.status, subscription_expires_at: row.subscription_expires_at };
              const dirty = !!draft.trial || draft.plan !== row.plan || draft.status !== row.status || draft.subscription_expires_at !== row.subscription_expires_at;
              const trialEligible = !!row.createdBy && !row.subscription_exempt && row.status === "active" && !(row.plan !== "free" && Date.parse(row.subscription_expires_at || "") > Date.now() + 7 * 86400000);
              return (
                <tr className="border-t border-line" key={row.id}>
                  <td className="px-4 py-4 font-semibold">{row.name}</td>
                  <td className="px-4 py-4">{row.owner}</td>
                  <td className="px-4 py-4">
                    <Select
                      className="w-48"
                      value={draft.trial ? "pro_trial" : draft.plan}
                      onChange={(event) => {
                        const value = event.target.value;
                        setDrafts(current => ({ ...current, [row.id]: value === "pro_trial" ? { ...draft, plan: "pro", trial: true } : { ...draft, plan: value as PlanId, trial: false } }));
                      }}
                    >
                      <option value="free">Free</option>
                      <option value="starter">Lite</option>
                      <option value="business">Business</option>
                      <option value="pro">Pro</option>
                      {trialEligible && <option value="pro_trial">Pro · 7 days free</option>}
                    </Select>
                    {draft.trial && <p className="mt-2 text-xs text-emerald-700">7 days from saving, then Free.</p>}
                  </td>
                  <td className="px-4 py-4">
                    <button
                      className="rounded-full"
                      onClick={() =>
                        setDrafts((current) => ({
                          ...current,
                          [row.id]: {
                            ...draft,
                            status: draft.status === "active" ? "revoked" : "active",
                          },
                        }))
                      }
                    >
                      <Badge tone={draft.status === "active" ? "green" : "red"}>{draft.status}</Badge>
                    </button>
                  </td>
                  <td className="px-4 py-4">
                    {row.subscription_exempt ? <span>Exempt</span> : draft.trial ? <span className="text-xs">Automatic: 7 days after activation</span> : <div className="grid gap-1"><input aria-label="Subscription expiry" type="date" className="rounded border border-line bg-transparent p-2" value={draft.subscription_expires_at?.slice(0,10) || ""} onChange={e => {const date=e.target.value;setDrafts(current=>({...current,[row.id]:{...draft,subscription_expires_at:date ? new Date(date+"T20:59:59.999Z").toISOString() : null}}));}}/>{row.subscription_expires_at && <span className="text-xs text-muted">{new Date(row.subscription_expires_at).toLocaleString("en-UG", { timeZone: "Africa/Kampala" })} EAT</span>}</div>}
                  </td>
                  <td className="px-4 py-4">
                    <Button disabled={!dirty || !!saving || loading || !row.createdBy} onClick={() => void save(row)}>
                      <Save size={15} /> {saving === row.id ? "Saving…" : draft.trial ? "Activate free trial" : "Save access"}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function FounderMetric({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-5">
      <small className="text-muted">{label}</small>
      <b className="mt-3 block text-2xl">{value}</b>
    </Card>
  );
}
