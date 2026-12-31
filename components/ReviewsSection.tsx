"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase-browser";

type Review = {
  id: string;
  customer_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

function Stars({
  value,
  onChange,
}: {
  value: number;
  onChange?: (v: number) => void;
}) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n)}
          className={
            "text-xl leading-none " +
            (onChange ? "cursor-pointer " : "cursor-default ") +
            (n <= value ? "text-accent" : "text-border")
          }
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export default function ReviewsSection({ productId }: { productId: string }) {
  const supabase = createClient();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function loadReviews() {
    const { data } = await supabase
      .from("reviews")
      .select("id, customer_name, rating, comment, created_at")
      .eq("product_id", productId)
      .order("created_at", { ascending: false });
    setReviews((data as Review[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const average =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!orderId.trim()) {
      setError("Enter the order number you received when your order was confirmed.");
      return;
    }
    setSubmitting(true);

    const { error: insertError } = await supabase.from("reviews").insert({
      product_id: productId,
      order_id: orderId.trim().toUpperCase(),
      customer_name: customerName.trim() || "Customer",
      rating,
      comment: comment.trim() || null,
    });

    if (insertError) {
      if (insertError.code === "23505") {
        setError("That order number has already been used to review this product.");
      } else if (insertError.code === "42501") {
        setError(
          "We couldn't find that order number. Please check it matches the number we gave you when your order was confirmed."
        );
      } else {
        setError(insertError.message);
      }
      setSubmitting(false);
      return;
    }

    setOrderId("");
    setCustomerName("");
    setRating(5);
    setComment("");
    setSubmitting(false);
    setSuccess(true);
    setShowForm(false);
    await loadReviews();
  }

  return (
    <section className="mt-16 border-t border-border pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl">Customer Reviews</h2>
          {reviews.length > 0 ? (
            <div className="mt-1 flex items-center gap-2">
              <Stars value={Math.round(average)} />
              <span className="text-sm text-muted">
                {average.toFixed(1)} out of 5 ({reviews.length} review
                {reviews.length === 1 ? "" : "s"})
              </span>
            </div>
          ) : (
            !loading && (
              <p className="mt-1 text-sm text-muted">
                No reviews yet. Bought this item? Be the first to review it.
              </p>
            )
          )}
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={() => {
              setShowForm(true);
              setSuccess(false);
            }}
            className="rounded border border-border px-4 py-2 text-sm hover:border-accent"
          >
            Write a review
          </button>
        )}
      </div>

      {success && (
        <p className="mt-4 text-sm text-accent">
          Thank you, your review has been posted.
        </p>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="card mt-5 max-w-md rounded-lg p-5">
          <label className="block text-sm text-muted">Your rating</label>
          <div className="mt-1">
            <Stars value={rating} onChange={setRating} />
          </div>

          <label className="mt-4 block text-sm text-muted">Order number</label>
          <input
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            placeholder="e.g. TC-0182"
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
          />
          <p className="mt-1 text-xs text-muted">
            The order number we gave you when your payment was confirmed. It
            shows your review comes from a real buyer.
          </p>

          <label className="mt-4 block text-sm text-muted">Your name (optional)</label>
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
          />

          <label className="mt-4 block text-sm text-muted">Your review (optional)</label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-2"
          />

          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

          <div className="mt-4 flex gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary rounded px-4 py-2 font-medium disabled:opacity-60"
            >
              {submitting ? "Submitting…" : "Submit review"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded border border-border px-4 py-2"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="mt-8 space-y-4">
        {loading && <p className="text-muted">Loading reviews…</p>}
        {!loading &&
          reviews.map((r) => (
            <div key={r.id} className="card rounded-lg p-4">
              <div className="flex items-center justify-between">
                <p className="font-medium">{r.customer_name}</p>
                <Stars value={r.rating} />
              </div>
              <p className="mt-1 text-xs text-muted">
                {new Date(r.created_at).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
              {r.comment && <p className="mt-2 text-sm">{r.comment}</p>}
            </div>
          ))}
      </div>
    </section>
  );
}
