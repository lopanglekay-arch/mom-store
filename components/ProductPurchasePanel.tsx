"use client";

import { useState } from "react";
import ProductGallery from "@/components/ProductGallery";
import AddToCartButton from "@/components/AddToCartButton";
import type { Product } from "@/components/ProductCard";

export default function ProductPurchasePanel({
  product,
  discountAmount,
  galleryImages,
}: {
  product: Product;
  /** Pula off (student discount), 0 when not unlocked or not set. */
  discountAmount: number;
  galleryImages: string[];
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  // "Pick N pictures" products (e.g. a 3-pack of boxers where the customer
  // chooses 3 designs). Only active when there are enough pictures to pick.
  const pickCount = Math.max(1, Math.floor(Number(product.pick_count) || 1));
  const needsPicks = pickCount > 1 && galleryImages.length >= pickCount;
  const [picked, setPicked] = useState<number[]>([]);
  const pickedUrls = [...picked]
    .sort((a, b) => a - b)
    .map((i) => galleryImages[i]);

  function togglePick(i: number) {
    setActiveIndex(i);
    setPicked((prev) =>
      prev.includes(i)
        ? prev.filter((x) => x !== i)
        : prev.length >= pickCount
        ? prev
        : [...prev, i]
    );
  }

  const selectedImageUrl = needsPicks
    ? pickedUrls[0] ?? galleryImages[activeIndex] ?? product.image_url
    : galleryImages[activeIndex] ?? product.image_url;

  const options = product.price_options ?? [];
  const hasOptions = options.length > 1;
  const [optionIndex, setOptionIndex] = useState(0);
  const selectedOption = hasOptions ? options[optionIndex] : null;

  const basePrice = selectedOption
    ? Number(selectedOption.price)
    : Number(product.price);
  const finalPrice = Math.max(0, basePrice - discountAmount);

  return (
    <div className="grid min-w-0 gap-10 md:grid-cols-2">
      <ProductGallery
        images={galleryImages}
        name={product.name}
        activeIndex={activeIndex}
        onActiveChange={setActiveIndex}
      />

      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wide text-muted">
          {product.category}
        </p>
        <h1 className="mt-1 font-display text-3xl">{product.name}</h1>
        {finalPrice < basePrice ? (
          <div className="mt-3 flex items-baseline gap-3">
            <p className="text-lg text-muted line-through">
              P{basePrice.toFixed(2)}
            </p>
            <p className="text-2xl text-accent">P{finalPrice.toFixed(2)}</p>
          </div>
        ) : (
          <p className="mt-3 text-2xl text-accent">P{basePrice.toFixed(2)}</p>
        )}
        <p className="mt-5 text-muted">{product.description}</p>

        {hasOptions && (
          <div className="mt-6">
            <p className="mb-2 text-sm text-muted">Choose your version</p>
            <div className="flex flex-wrap gap-2">
              {options.map((o, i) => {
                const optFinal = Math.max(0, Number(o.price) - discountAmount);
                return (
                  <button
                    key={o.label}
                    type="button"
                    onClick={() => setOptionIndex(i)}
                    className={
                      "rounded-lg border px-4 py-2 text-left text-sm " +
                      (optionIndex === i
                        ? "border-accent bg-accent text-bg font-semibold"
                        : "border-border")
                    }
                  >
                    <span className="block">{o.label}</span>
                    <span className="block text-xs opacity-80">
                      P{optFinal.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {needsPicks && (
          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between">
              <p className="text-sm text-muted">
                Choose {pickCount} pictures
              </p>
              <p
                className={
                  "text-sm " +
                  (picked.length === pickCount ? "text-accent" : "text-muted")
                }
              >
                {picked.length} of {pickCount} selected
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {galleryImages.map((url, i) => {
                const order = picked.indexOf(i);
                const isPicked = order !== -1;
                const full = picked.length >= pickCount && !isPicked;
                return (
                  <button
                    key={url}
                    type="button"
                    onClick={() => togglePick(i)}
                    aria-pressed={isPicked}
                    className={
                      "relative aspect-square overflow-hidden rounded border-2 transition " +
                      (isPicked ? "border-accent" : "border-transparent") +
                      (full ? " opacity-40" : "")
                    }
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`${product.name} ${i + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {isPicked && (
                      <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-xs font-semibold text-bg">
                        {[...picked].sort((a, b) => a - b).indexOf(i) + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {picked.length >= pickCount && (
              <p className="mt-2 text-xs text-muted">
                You&apos;ve chosen all {pickCount}. Tap a picture again to swap
                it out.
              </p>
            )}
          </div>
        )}

        <div className="mt-8">
          <AddToCartButton
            product={product}
            effectivePrice={finalPrice}
            option={selectedOption?.label ?? null}
            selectedImageUrl={selectedImageUrl}
            picks={needsPicks ? pickedUrls : null}
            requiredPicks={needsPicks ? pickCount : 0}
          />
        </div>
      </div>
    </div>
  );
}
