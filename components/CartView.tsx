"use client";

import { useState } from "react";
import { useCart } from "@/lib/cart-context";
import { buildWhatsAppOrderLink } from "@/lib/whatsapp";
import { calcDeposit } from "@/lib/deposit";
import { calcPromoDiscount, describePromo, type AppliedPromo } from "@/lib/promo";
import { createClient } from "@/lib/supabase-browser";
import Link from "next/link";

export default function CartView({
  whatsappNumber,
  depositPercent,
  minimumOrderTotal,
}: {
  whatsappNumber: string;
  depositPercent: number;
  minimumOrderTotal: number;
}) {
  const { items, removeItem, updateQuantity, total } = useCart();
  const [name, setName] = useState("");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoChecking, setPromoChecking] = useState(false);

  async function applyPromo() {
    const code = promoInput.trim();
    if (!code || appliedPromo) return;
    setPromoError(null);
    setPromoChecking(true);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("validate_promo_code", {
      code_input: code,
    });
    setPromoChecking(false);
    if (error) {
      setPromoError("We couldn't check that code right now. Please try again.");
      return;
    }
    const match = Array.isArray(data) ? data[0] : null;
    if (!match) {
      setPromoError("This promo code isn't valid or has expired.");
      return;
    }
    setAppliedPromo({
      code: match.code,
      promoter_name: match.promoter_name ?? "",
      discount_type: match.discount_type,
      discount_value: Number(match.discount_value),
    });
    setPromoInput("");
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl">Your cart is empty</h1>
        <Link href="/shop" className="mt-4 inline-block text-accent underline">
          Continue shopping
        </Link>
      </main>
    );
  }

  // "total" from the cart is the subtotal. The promo comes off it, and the
  // deposit is worked out on the discounted amount. The minimum order is
  // checked on the subtotal, before any promo.
  const subtotal = total;
  const promoDiscount = calcPromoDiscount(subtotal, appliedPromo);
  const finalTotal = Math.max(0, Math.round((subtotal - promoDiscount) * 100) / 100);

  const { deposit, balance, percent } = calcDeposit(finalTotal, depositPercent);

  const belowMinimum = minimumOrderTotal > 0 && subtotal < minimumOrderTotal;
  const amountRemaining = Math.max(0, minimumOrderTotal - subtotal);

  const whatsappLink = buildWhatsAppOrderLink(
    whatsappNumber,
    items,
    finalTotal,
    name,
    deposit,
    balance,
    percent,
    appliedPromo
      ? {
          code: appliedPromo.code,
          promoter: appliedPromo.promoter_name,
          discount: promoDiscount,
          subtotal,
        }
      : null
  );

  return (
    <>
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="font-display text-3xl">Your cart</h1>

        <div className="mt-6 space-y-4">
          {items.map((item) => {
            const variantParts = [
              item.option,
              item.color,
              item.size ? `Size ${item.size}` : null,
            ].filter(Boolean);
            return (
              <div
                key={`${item.id}-${item.option ?? ""}-${item.color ?? ""}-${item.size ?? ""}-${(item.picks ?? []).join("|")}`}
                className="card flex items-center gap-4 rounded-lg p-4"
              >
                <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded bg-bg">
                  {item.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="flex-1">
                  <p className="font-medium">{item.name}</p>
                  {variantParts.length > 0 && (
                    <p className="text-xs text-muted">
                      {variantParts.join(" · ")}
                    </p>
                  )}
                  {item.picks && item.picks.length > 0 && (
                    <div className="mt-1 flex gap-1">
                      {item.picks.map((url) => (
                        <div
                          key={url}
                          className="h-8 w-8 overflow-hidden rounded bg-bg"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt="" className="h-full w-full object-cover" />
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-sm text-muted">
                    P{item.price.toFixed(2)} each —{" "}
                    {item.availability === "by_order"
                      ? "Available by order"
                      : "Readily Available"}
                  </p>
                </div>
                <input
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(e) =>
                    updateQuantity(
                      item.id,
                      item.color,
                      item.size,
                      item.option ?? null,
                      Number(e.target.value),
                      item.picks ?? null
                    )
                  }
                  className="w-16 rounded border border-border bg-surface px-2 py-1 text-center"
                />
                <button
                  onClick={() =>
                    removeItem(
                      item.id,
                      item.color,
                      item.size,
                      item.option ?? null,
                      item.picks ?? null
                    )
                  }
                  className="text-sm text-muted hover:text-text"
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-8 card rounded-lg p-5">
          <p className="text-sm font-medium">Promo code</p>
          {appliedPromo ? (
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-sm text-accent">
                {appliedPromo.code} applied — {describePromo(appliedPromo)}
              </p>
              <button
                type="button"
                onClick={() => {
                  setAppliedPromo(null);
                  setPromoError(null);
                }}
                className="text-sm text-muted hover:text-text"
              >
                Remove
              </button>
            </div>
          ) : (
            <>
              <div className="mt-2 flex gap-2">
                <input
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" && (e.preventDefault(), applyPromo())
                  }
                  placeholder="Enter promo code"
                  className="flex-1 rounded border border-border bg-surface px-3 py-2 uppercase"
                />
                <button
                  type="button"
                  onClick={applyPromo}
                  disabled={promoChecking || !promoInput.trim()}
                  className="rounded border border-border px-4 py-2 text-sm disabled:opacity-60"
                >
                  {promoChecking ? "Checking…" : "Apply"}
                </button>
              </div>
              {promoError && (
                <p className="mt-2 text-sm text-red-400">{promoError}</p>
              )}
            </>
          )}
          <p className="mt-2 text-xs text-muted">
            One promo code per order. To use a different code, remove the
            current one first.
          </p>
        </div>

        <div className="mt-4 border-t border-border pt-6">
          {appliedPromo && (
            <>
              <div className="flex items-center justify-between text-sm text-muted">
                <span>Subtotal</span>
                <span>P{subtotal.toFixed(2)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-sm text-accent">
                <span>Promo ({appliedPromo.code})</span>
                <span>-P{promoDiscount.toFixed(2)}</span>
              </div>
            </>
          )}
          <div className="mt-2 flex items-center justify-between">
            <span className="text-lg">Total</span>
            <span className="text-xl text-accent">P{finalTotal.toFixed(2)}</span>
          </div>
        </div>

        <div className="mt-4 card rounded-lg p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">
              Deposit to make your order ({percent}%)
            </span>
            <span className="text-lg font-semibold text-accent">
              P{deposit.toFixed(2)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-sm text-muted">Balance due later</span>
            <span className="text-sm">P{balance.toFixed(2)}</span>
          </div>
        </div>

        {belowMinimum && (
          <div className="mt-4 rounded-lg border border-accent/60 bg-accent/10 p-4 text-sm">
            <p className="text-accent">
              A minimum order of P{minimumOrderTotal.toFixed(2)} is required
              to proceed to checkout. Please add P{amountRemaining.toFixed(2)}{" "}
              more to your cart to continue.
            </p>
          </div>
        )}

        <div className="mt-4 card rounded-lg p-5">
          <h2 className="font-display text-xl">
            Other Payment Method — Contact us on WhatsApp
          </h2>
          <p className="mt-2 text-sm text-muted">
            We don&apos;t process payment on this site. Send your order on
            WhatsApp and we&apos;ll arrange your deposit and delivery.
          </p>

          <label className="mt-4 block text-sm text-muted">Your name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="So we know who's ordering"
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
          />

          {belowMinimum ? (
            <button
              type="button"
              disabled
              className="mt-4 block w-full cursor-not-allowed rounded bg-border px-6 py-3 text-center font-medium text-muted"
            >
              Minimum order not yet reached
            </button>
          ) : (
            <a
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary mt-4 block w-full rounded px-6 py-3 text-center font-medium transition hover:opacity-90"
            >
              Send order on WhatsApp
            </a>
          )}
        </div>
      </main>
    </>
  );
}
