// Promo code maths, shared by the cart page and the WhatsApp message.
export type AppliedPromo = {
  code: string;
  promoter_name: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
};

export function calcPromoDiscount(subtotal: number, promo: AppliedPromo | null) {
  if (!promo) return 0;
  const raw =
    promo.discount_type === "percent"
      ? (subtotal * Number(promo.discount_value)) / 100
      : Number(promo.discount_value);
  // Never more than the cart is worth, and always whole cents.
  return Math.min(subtotal, Math.round(raw * 100) / 100);
}

export function describePromo(promo: Pick<AppliedPromo, "discount_type" | "discount_value">) {
  return promo.discount_type === "percent"
    ? `${Number(promo.discount_value)}% off`
    : `P${Number(promo.discount_value).toFixed(2)} off`;
}
