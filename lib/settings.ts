import { createClient } from "@/lib/supabase-server";

export type SiteSettings = {
  site_name: string;
  logo_url: string | null;
  whatsapp_number: string;
  hero_location: string;
  hero_headline: string;
  hero_subtitle: string;
  hero_button_text: string;
  hero_image_url: string | null;
  instagram_url: string;
  tiktok_url: string;
  deposit_percent: number;
  minimum_order_total: number;
};

const DEFAULTS: SiteSettings = {
  site_name: "My Store",
  logo_url: null,
  whatsapp_number: "26772885122",
  hero_location: "Botswana",
  hero_headline: "MY STORE",
  hero_subtitle: "Quality picks, ordered easily on WhatsApp.",
  hero_button_text: "Shop New Arrivals",
  hero_image_url: null,
  instagram_url: "",
  tiktok_url: "https://www.tiktok.com/@kwakaparing.com",
  deposit_percent: 60,
  minimum_order_total: 0,
};

export async function getSiteSettings(): Promise<SiteSettings> {
  const supabase = createClient();
  const { data } = await supabase
    .from("settings")
    .select(
      "site_name, logo_url, whatsapp_number, hero_location, hero_headline, hero_subtitle, hero_button_text, hero_image_url, instagram_url, tiktok_url, deposit_percent, minimum_order_total"
    )
    .eq("id", 1)
    .maybeSingle();

  if (!data) return DEFAULTS;

  return {
    site_name: data.site_name ?? DEFAULTS.site_name,
    logo_url: data.logo_url ?? null,
    whatsapp_number: data.whatsapp_number ?? DEFAULTS.whatsapp_number,
    hero_location: data.hero_location ?? DEFAULTS.hero_location,
    hero_headline: data.hero_headline ?? DEFAULTS.hero_headline,
    hero_subtitle: data.hero_subtitle ?? DEFAULTS.hero_subtitle,
    hero_button_text: data.hero_button_text ?? DEFAULTS.hero_button_text,
    hero_image_url: data.hero_image_url ?? null,
    instagram_url: data.instagram_url ?? DEFAULTS.instagram_url,
    tiktok_url: data.tiktok_url ?? DEFAULTS.tiktok_url,
    deposit_percent:
      data.deposit_percent != null
        ? Number(data.deposit_percent)
        : DEFAULTS.deposit_percent,
    minimum_order_total:
      data.minimum_order_total != null
        ? Number(data.minimum_order_total)
        : DEFAULTS.minimum_order_total,
  };
}
