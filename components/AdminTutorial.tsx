"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

const STEPS = [
  { title: "Welcome", text: "This is your admin area. Only you can see it. This short tour shows you what each part does." },
  { href: "/admin/settings", title: "1. Branding", text: "Start here. Type your business name, add your logo and main picture, check your WhatsApp number and social links, then save." },
  { href: "/admin/categories", title: "2. Categories", text: "Make the groups your products belong to, for example Dresses or Bags. Do this before adding products." },
  { href: "/admin/products", title: "3. Products", text: "Add each item with its name, price, category and photos. You can also edit, hide or delete it later." },
  { href: "/admin/catalogs", title: "4. Catalog Buttons", text: "These are the big picture cards customers tap after Shop Now. Give each one a picture." },
  { href: "/admin/orders", title: "5. Orders", text: "Customers send orders to your WhatsApp. Record them here and update the stage so they can track their order." },
  { href: "/admin/promo-codes", title: "6. Promo Codes", text: "Create discount codes to give to customers. Optional." },
  { href: "/admin/schools", title: "7. Schools and Student Access", text: "Settings for student discounts. You can ignore these if you do not offer any." },
  { href: "/admin/suggestions", title: "8. Suggestions", text: "Messages and pictures customers send you about what they would like you to stock." },
  { title: "You are ready", text: "To come back to this area, add /admin to the end of your website address and sign in." },
];

export default function AdminTutorial() {
  const [step, setStep] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (data.user && !data.user.user_metadata?.admin_tour_done) setStep(0);
      });
  }, []);

  useEffect(() => setHidden(false), [step]);

  if (step === null) return null;
  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  async function finish() {
    setStep(null);
    await createClient().auth.updateUser({ data: { admin_tour_done: true } });
  }

  return (
    <div role="dialog" aria-label="Admin tutorial" className="card fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-lg p-4 shadow-xl">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>Step {step + 1} of {STEPS.length}</span>
        <button onClick={() => setHidden(!hidden)}>{hidden ? "Show" : "Hide to look around"}</button>
      </div>
      <h2 className="mt-1 font-display text-xl">{current.title}</h2>
      {!hidden && <p className="mt-1 text-sm">{current.text}</p>}
      {!hidden && current.href && pathname !== current.href && (
        <Link href={current.href} onClick={() => setHidden(true)} className="mt-2 inline-block text-sm text-accent underline">
          Open this page
        </Link>
      )}
      <div className="mt-3 flex items-center justify-between">
        <button onClick={finish} className="text-sm text-muted">Skip tour</button>
        <div className="flex gap-2">
          {step > 0 && <button onClick={() => setStep(step - 1)} className="rounded border border-border px-3 py-1.5 text-sm">Back</button>}
          <button onClick={() => (last ? finish() : setStep(step + 1))} className="btn-primary rounded px-4 py-1.5 text-sm">{last ? "Finish" : "Next"}</button>
        </div>
      </div>
    </div>
  );
}
