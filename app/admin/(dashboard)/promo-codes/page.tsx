import { createClient } from "@/lib/supabase-server";
import PromoCodesManager from "@/components/PromoCodesManager";

export const revalidate = 0;

export default async function AdminPromoCodesPage() {
  const supabase = createClient();
  const { data: codes } = await supabase
    .from("promo_codes")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <div>
      <h1 className="font-display text-2xl">Promo codes</h1>
      <p className="mt-2 text-muted">
        Create a code for each promoter and choose the benefit it gives.
        Customers type the code on the cart page. Only one code can be used per
        order. The code and promoter name appear in the WhatsApp order message
        so you can see who brought the sale.
      </p>
      <PromoCodesManager initialCodes={codes ?? []} />
    </div>
  );
}
