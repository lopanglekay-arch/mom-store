"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase-browser";

type PromoCode = {
  id: string;
  code: string;
  promoter_name: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  active: boolean;
  expires_at: string | null;
};

export default function PromoCodesManager({
  initialCodes,
}: {
  initialCodes: PromoCode[];
}) {
  const supabase = createClient();
  const [codes, setCodes] = useState<PromoCode[]>(initialCodes);
  const [code, setCode] = useState("");
  const [promoter, setPromoter] = useState("");
  const [type, setType] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("");
  const [expiry, setExpiry] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, "");
    const num = Number(value);
    if (!cleanCode) {
      setError("Enter a code.");
      return;
    }
    if (Number.isNaN(num) || num <= 0) {
      setError("The benefit must be a number above 0.");
      return;
    }
    if (type === "percent" && num > 100) {
      setError("A percentage can't be more than 100.");
      return;
    }

    setSaving(true);
    const { data, error: insertError } = await supabase
      .from("promo_codes")
      .insert({
        code: cleanCode,
        promoter_name: promoter.trim(),
        discount_type: type,
        discount_value: num,
        // Expires at the end of the chosen day.
        expires_at: expiry ? new Date(expiry + "T23:59:59").toISOString() : null,
      })
      .select()
      .single();

    if (insertError) {
      setError(
        insertError.code === "23505"
          ? `The code "${cleanCode}" already exists.`
          : insertError.message
      );
    } else if (data) {
      setCodes((prev) => [data as PromoCode, ...prev]);
      setCode("");
      setPromoter("");
      setValue("");
      setExpiry("");
    }
    setSaving(false);
  }

  async function toggleActive(c: PromoCode) {
    const { error: updateError } = await supabase
      .from("promo_codes")
      .update({ active: !c.active })
      .eq("id", c.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setCodes((prev) =>
      prev.map((x) => (x.id === c.id ? { ...x, active: !c.active } : x))
    );
  }

  async function deleteCode(c: PromoCode) {
    if (!confirm(`Delete code ${c.code}? This can't be undone.`)) return;
    const { error: deleteError } = await supabase
      .from("promo_codes")
      .delete()
      .eq("id", c.id);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setCodes((prev) => prev.filter((x) => x.id !== c.id));
  }

  function benefit(c: PromoCode) {
    return c.discount_type === "percent"
      ? `${Number(c.discount_value)}% off`
      : `P${Number(c.discount_value).toFixed(2)} off`;
  }

  function status(c: PromoCode) {
    if (!c.active) return "Paused";
    if (c.expires_at && new Date(c.expires_at) < new Date()) return "Expired";
    return "Active";
  }

  return (
    <div className="mt-6 grid gap-8 md:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        {codes.length === 0 && (
          <p className="text-muted">No promo codes yet. Create one from the form.</p>
        )}
        {codes.map((c) => (
          <div key={c.id} className="card flex items-center gap-4 rounded-lg p-3">
            <div className="flex-1">
              <p className="font-medium">
                {c.code}{" "}
                <span className="text-muted">
                  {c.promoter_name ? `— ${c.promoter_name}` : ""}
                </span>
              </p>
              <p className="text-sm text-muted">
                {benefit(c)} · {status(c)}
                {c.expires_at &&
                  ` · Ends ${new Date(c.expires_at).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}`}
              </p>
            </div>
            <button onClick={() => toggleActive(c)} className="text-sm text-accent">
              {c.active ? "Pause" : "Resume"}
            </button>
            <button onClick={() => deleteCode(c)} className="text-sm text-red-400">
              Delete
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={addCode} className="card h-fit rounded-lg p-5">
        <h2 className="font-display text-lg">New promo code</h2>

        <label className="mt-3 block text-sm text-muted">Code</label>
        <input
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="e.g. THABO10"
          className="mt-1 w-full rounded border border-border bg-surface px-3 py-2 uppercase"
        />

        <label className="mt-3 block text-sm text-muted">Promoter name (optional)</label>
        <input
          value={promoter}
          onChange={(e) => setPromoter(e.target.value)}
          placeholder="Who is this code for?"
          className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
        />

        <label className="mt-3 block text-sm text-muted">Benefit</label>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as "percent" | "fixed")}
          className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
        >
          <option value="percent">Percentage off the order (%)</option>
          <option value="fixed">Fixed amount off the order (P)</option>
        </select>
        <input
          type="number"
          min="0"
          step="0.01"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={type === "percent" ? "e.g. 10" : "e.g. 50"}
          className="mt-2 w-full rounded border border-border bg-surface px-3 py-2"
        />

        <label className="mt-3 block text-sm text-muted">Last day valid (optional)</label>
        <input
          type="date"
          value={expiry}
          onChange={(e) => setExpiry(e.target.value)}
          className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
        />

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="btn-primary mt-4 rounded px-4 py-2 font-medium disabled:opacity-60"
        >
          {saving ? "Saving…" : "Create code"}
        </button>
      </form>
    </div>
  );
}
