
-- ===== schema =====
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run

-- ── Products ────────────────────────────────────────────────────────────
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(10,2) not null default 0,
  category text not null default 'Streetwear',
  image_url text,
  created_at timestamptz not null default now()
);

alter table products enable row level security;

-- Anyone can view products (storefront is public).
create policy "Public can view products"
  on products for select
  using (true);

-- Only signed-in admins can add/edit/delete.
create policy "Authenticated users can insert products"
  on products for insert
  to authenticated
  with check (true);

create policy "Authenticated users can update products"
  on products for update
  to authenticated
  using (true);

create policy "Authenticated users can delete products"
  on products for delete
  to authenticated
  using (true);

-- ── Site settings (branding) — single row, id = 1 ─────────────────────
create table if not exists settings (
  id int primary key default 1,
  site_name text not null default 'The Collector',
  whatsapp_number text not null default '26772319455',
  logo_url text,
  logo_path text,
  updated_at timestamptz not null default now()
);

insert into settings (id, site_name, whatsapp_number)
values (1, 'The Collector', '26772319455')
on conflict (id) do nothing;

alter table settings enable row level security;

create policy "Public can view settings"
  on settings for select
  using (true);

create policy "Authenticated users can update settings"
  on settings for update
  to authenticated
  using (true);

create policy "Authenticated users can insert settings"
  on settings for insert
  to authenticated
  with check (true);

-- ── Storage buckets ─────────────────────────────────────────────────────
-- Run these, then double check in Storage > Buckets that both show "Public".
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('branding', 'branding', true)
on conflict (id) do nothing;

create policy "Public can view product images"
  on storage.objects for select
  using (bucket_id = 'product-images');

create policy "Authenticated users can upload product images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images');

create policy "Authenticated users can delete product images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images');

create policy "Public can view branding files"
  on storage.objects for select
  using (bucket_id = 'branding');

create policy "Authenticated users can upload branding files"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'branding');

create policy "Authenticated users can delete branding files"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'branding');

-- ===== migration_v2 =====
-- migration_v2.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of the existing schema.sql — only adds new things.

-- ── Products: colors, sizes, availability ──────────────────────────────
alter table products add column if not exists colors jsonb not null default '[]';
-- colors format: [{"label": "Black", "hex": "#1a1a1a"}, ...]

alter table products add column if not exists sizes text[] not null default '{}';
-- sizes format: ["S", "M", "L"] or ["40", "41", "42"] — free text, your call per product

alter table products add column if not exists availability text not null default 'in_stock';
alter table products drop constraint if exists products_availability_check;
alter table products add constraint products_availability_check
  check (availability in ('in_stock', 'by_order'));

-- ── Orders: tracking ─────────────────────────────────────────────────────
create table if not exists orders (
  id text primary key,              -- your existing order number, e.g. "TC-0182"
  customer_name text not null default 'Customer',
  current_stage text not null default 'placed',
  updated_at timestamptz not null default now(),
  history jsonb not null default '[]'  -- [{ "stage": "placed", "note": "", "timestamp": "..." }]
);

alter table orders drop constraint if exists orders_stage_check;
alter table orders add constraint orders_stage_check
  check (current_stage in (
    'placed', 'sourcing', 'export', 'transit', 'arrived', 'out_for_delivery', 'delivered'
  ));

alter table orders enable row level security;

-- IMPORTANT: no public "select" policy on the orders table itself.
-- This is intentional — it stops anyone from listing every order (the exact
-- problem you flagged with the courier dashboard). Public lookups only ever
-- go through the function below, which returns one order at a time.

create policy "Authenticated users can view orders"
  on orders for select
  to authenticated
  using (true);

create policy "Authenticated users can insert orders"
  on orders for insert
  to authenticated
  with check (true);

create policy "Authenticated users can update orders"
  on orders for update
  to authenticated
  using (true);

create policy "Authenticated users can delete orders"
  on orders for delete
  to authenticated
  using (true);

-- Public, single-order lookup function — the only way an anonymous visitor
-- can read order data, and only if they already know the exact order number.
create or replace function get_order_status(order_id text)
returns table (customer_name text, current_stage text, history jsonb)
language sql
security definer
set search_path = public
as $$
  select customer_name, current_stage, history
  from orders
  where id = order_id;
$$;

grant execute on function get_order_status(text) to anon, authenticated;

-- ===== migration_v3 =====
-- migration_v3.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run

-- Adds a proper multi-image gallery per product.
-- `image_url` stays as-is (used as the main/thumbnail image everywhere it
-- already was — product cards, cart, WhatsApp message) so nothing else
-- breaks. `images` is the full gallery array shown on the product page.

alter table products add column if not exists images text[] not null default '{}';

-- Backfill: for any existing product that only has image_url set,
-- put that single image into the new images array too.
update products
set images = array[image_url]
where images = '{}' and image_url is not null;

-- ===== migration_v4 =====
-- migration_v4.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of everything before it.

-- ── IMPORTANT CONTEXT ────────────────────────────────────────────────────
-- Every policy so far has used "to authenticated using (true)" for admin
-- actions (add/edit/delete products, settings, orders). That was safe only
-- because the ONLY person who could ever be "authenticated" was you.
--
-- This migration adds student sign-in, which means verified students will
-- also become "authenticated" users. So this migration does two things at
-- once: (1) adds student verification, and (2) rewrites every admin policy
-- to check "is this person actually the admin" instead of "is this person
-- logged in as anyone." Skipping part 2 would let a verified student edit
-- your products or change your WhatsApp number.

-- ── Admins ──────────────────────────────────────────────────────────────
create table if not exists admins (
  email text primary key
);

alter table admins enable row level security;
-- Deliberately no select/insert/update/delete policies for anyone via the
-- API — this table is only ever read from inside the security-definer
-- function below. Add/remove admins directly in the SQL Editor.

-- Add yourself as admin now (use the exact email you log into /admin with):
insert into admins (email) values ('lopimahlatsi@gmail.com')
on conflict (email) do nothing;

create or replace function is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from admins where email = auth.email()
  );
$$;

grant execute on function is_admin() to anon, authenticated;

-- ── Schools (email domains eligible for the student catalog) ───────────
create table if not exists school_domains (
  domain text primary key,       -- e.g. 'biust.ac.bw' (no @)
  school_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table school_domains enable row level security;

create policy "Admins can view school domains"
  on school_domains for select
  to authenticated
  using (is_admin());

create policy "Admins can insert school domains"
  on school_domains for insert
  to authenticated
  with check (is_admin());

create policy "Admins can update school domains"
  on school_domains for update
  to authenticated
  using (is_admin());

create policy "Admins can delete school domains"
  on school_domains for delete
  to authenticated
  using (is_admin());

create or replace function is_verified_student()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from school_domains
    where active = true
      and domain = split_part(auth.email(), '@', 2)
  );
$$;

grant execute on function is_verified_student() to anon, authenticated;

-- ── Products: student-only flag ─────────────────────────────────────────
alter table products add column if not exists student_only boolean not null default false;

-- Replace the old "anyone can see everything" policy with three narrower
-- ones: the general catalog stays fully public; student-only items are
-- only visible to sessions that pass is_verified_student(); admins see all.
drop policy if exists "Public can view products" on products;

create policy "Public can view general products"
  on products for select
  using (student_only = false);

create policy "Verified students can view student products"
  on products for select
  to authenticated
  using (student_only = true and is_verified_student());

create policy "Admins can view all products"
  on products for select
  to authenticated
  using (is_admin());

-- Admin write policies, now checking is_admin() instead of "any logged-in user".
drop policy if exists "Authenticated users can insert products" on products;
drop policy if exists "Authenticated users can update products" on products;
drop policy if exists "Authenticated users can delete products" on products;

create policy "Admins can insert products"
  on products for insert
  to authenticated
  with check (is_admin());

create policy "Admins can update products"
  on products for update
  to authenticated
  using (is_admin());

create policy "Admins can delete products"
  on products for delete
  to authenticated
  using (is_admin());

-- ── Settings: same tightening ────────────────────────────────────────────
drop policy if exists "Authenticated users can update settings" on settings;
drop policy if exists "Authenticated users can insert settings" on settings;

create policy "Admins can update settings"
  on settings for update
  to authenticated
  using (is_admin());

create policy "Admins can insert settings"
  on settings for insert
  to authenticated
  with check (is_admin());

-- ── Orders: same tightening ──────────────────────────────────────────────
drop policy if exists "Authenticated users can view orders" on orders;
drop policy if exists "Authenticated users can insert orders" on orders;
drop policy if exists "Authenticated users can update orders" on orders;
drop policy if exists "Authenticated users can delete orders" on orders;

create policy "Admins can view orders"
  on orders for select
  to authenticated
  using (is_admin());

create policy "Admins can insert orders"
  on orders for insert
  to authenticated
  with check (is_admin());

create policy "Admins can update orders"
  on orders for update
  to authenticated
  using (is_admin());

create policy "Admins can delete orders"
  on orders for delete
  to authenticated
  using (is_admin());

-- ── Storage: same tightening ─────────────────────────────────────────────
drop policy if exists "Authenticated users can upload product images" on storage.objects;
drop policy if exists "Authenticated users can delete product images" on storage.objects;
drop policy if exists "Authenticated users can upload branding files" on storage.objects;
drop policy if exists "Authenticated users can delete branding files" on storage.objects;

create policy "Admins can upload product images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

create policy "Admins can delete product images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

create policy "Admins can upload branding files"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'branding' and public.is_admin());

create policy "Admins can delete branding files"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'branding' and public.is_admin());

-- ===== migration_v5 =====
-- migration_v5.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of everything before it.

-- ── Categories (customizable, admin-managed) ────────────────────────────
-- Until now, "category" was just a free-text column on products, and the
-- admin form picked from a hardcoded list baked into the code (Streetwear,
-- Sneakers, Accessories, Watches). This adds a real table so you can add,
-- rename, or delete categories from /admin/categories without touching code.

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

alter table categories enable row level security;

create policy "Public can view categories"
  on categories for select
  using (true);

create policy "Admins can insert categories"
  on categories for insert
  to authenticated
  with check (is_admin());

create policy "Admins can update categories"
  on categories for update
  to authenticated
  using (is_admin());

create policy "Admins can delete categories"
  on categories for delete
  to authenticated
  using (is_admin());

-- Backfill: bring in every category name already used by a product, plus
-- the original four defaults, so nothing on the live site breaks.
insert into categories (name)
select distinct category from products
on conflict (name) do nothing;

insert into categories (name)
values ('Streetwear'), ('Sneakers'), ('Accessories'), ('Watches')
on conflict (name) do nothing;

-- Tie products.category to a real category row. on update cascade means
-- renaming a category in /admin/categories instantly relabels every
-- product that used the old name — no separate "rename products" step.
-- on delete restrict means the database itself refuses to delete a
-- category while products still point to it, backing up the "move
-- products first" flow in the admin UI.
alter table products
  drop constraint if exists products_category_fkey;

alter table products
  add constraint products_category_fkey
  foreign key (category) references categories(name)
  on update cascade
  on delete restrict;

-- ===== migration_v6 =====
-- migration_v6.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of everything before it.

-- ── Hero section content ─────────────────────────────────────────────
-- Powers the new homepage hero (headline, subtitle, location tag, button
-- text, and an optional background image) editable from /admin/settings.

alter table settings
  add column if not exists hero_location text not null default 'Palapye, Botswana',
  add column if not exists hero_headline text not null default 'THE COLLECTOR',
  add column if not exists hero_subtitle text not null default
    'Curated streetwear, sneakers, accessories & watches — sourced, verified, and held to one standard.',
  add column if not exists hero_button_text text not null default 'Shop New Arrivals',
  add column if not exists hero_image_url text,
  add column if not exists hero_image_path text;

-- ===== migration_v7 =====
-- migration_v7.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of everything before it.

-- ── Customizable social links ────────────────────────────────────────
-- Makes Instagram/TikTok URLs editable from /admin/settings instead of
-- being hardcoded in the Footer component.

alter table settings
  add column if not exists instagram_url text not null default
    'https://www.instagram.com/connoisseur.bw?igsh=MXZsb3lmaTQ4eG10dQ%3D%3D&utm_source=qr',
  add column if not exists tiktok_url text not null default
    'https://www.tiktok.com/@the.collectors.ma?_r=1&_t=ZS-97q5p1h4CsX';

-- ===== migration_v8 =====
-- migration_v8.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of everything before it.

-- ── Suggestion box ───────────────────────────────────────────────────
-- Lets customers send free-text feedback/requests, with an optional
-- name/contact and an optional photo. Visible only to admins.

create table if not exists suggestions (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  contact text,               -- optional name / WhatsApp number, customer-supplied
  image_path text,            -- storage path in the 'suggestion-images' bucket
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table suggestions enable row level security;

-- Anyone (including anonymous storefront visitors) can submit a suggestion,
-- but they can only INSERT — they cannot read, update, or delete rows,
-- so one customer can never see another customer's message.
create policy "Public can submit suggestions"
  on suggestions for insert
  to anon, authenticated
  with check (true);

-- Only signed-in admins can view, update (mark read), or delete.
create policy "Authenticated users can view suggestions"
  on suggestions for select
  to authenticated
  using (true);

create policy "Authenticated users can update suggestions"
  on suggestions for update
  to authenticated
  using (true);

create policy "Authenticated users can delete suggestions"
  on suggestions for delete
  to authenticated
  using (true);

-- ── Storage bucket for suggestion photos ────────────────────────────
-- Not public: images are only readable via signed URLs the admin panel
-- generates, so a suggestion photo can't be guessed/browsed by URL.
insert into storage.buckets (id, name, public)
values ('suggestion-images', 'suggestion-images', false)
on conflict (id) do nothing;

create policy "Public can upload suggestion images"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'suggestion-images');

create policy "Authenticated users can view suggestion images"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'suggestion-images');

create policy "Authenticated users can delete suggestion images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'suggestion-images');

-- ===== migration_v9 =====
-- migration_v9.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of everything before it (through migration_v8.sql).

-- ── CONTEXT ──────────────────────────────────────────────────────────────
-- This adds a second way into the student catalog, alongside the school-email
-- one from migration_v4.sql: a single unlock code you control from the admin
-- panel, with a start/expiry window and a kill switch. It also adds a
-- discount_amount field so you can put a Pula-off price on any product
-- (student-only or not) that only shows once a session is unlocked.
--
-- Students unlock with an anonymous Supabase session (no email/password) —
-- this needs "Allow anonymous sign-ins" turned on in
-- Supabase Dashboard > Authentication > Sign In / Providers.
-- Unlocks are re-checked every fresh browser session by design (see
-- StudentSessionGuard.tsx) — entering the code once doesn't unlock the
-- device permanently.

-- ── Per-product discount ────────────────────────────────────────────────
alter table products add column if not exists discount_amount numeric(10,2);

-- ── Unlock code settings — single row, id = 1 ──────────────────────────
create table if not exists student_unlock_settings (
  id int primary key default 1,
  code text not null default 'STUDENT',
  starts_at timestamptz,
  expires_at timestamptz,
  active boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into student_unlock_settings (id, code, active)
values (1, 'STUDENT', false)
on conflict (id) do nothing;

alter table student_unlock_settings enable row level security;

-- Students never read this table directly — they go through
-- redeem_student_code() below, which checks it server-side. Only the
-- admin panel reads/writes it directly.
create policy "Admins can view unlock settings"
  on student_unlock_settings for select
  to authenticated
  using (is_admin());

create policy "Admins can update unlock settings"
  on student_unlock_settings for update
  to authenticated
  using (is_admin());

-- ── Who has redeemed the code, keyed by their anonymous auth session ───
create table if not exists code_unlocks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  unlocked_at timestamptz not null default now()
);

alter table code_unlocks enable row level security;

create policy "Admins can view code unlocks"
  on code_unlocks for select
  to authenticated
  using (is_admin());

-- ── Attempt log — watch this if you suspect the code has leaked ────────
create table if not exists unlock_attempts (
  id uuid primary key default gen_random_uuid(),
  code_entered text not null,
  success boolean not null,
  user_id uuid,
  created_at timestamptz not null default now()
);

alter table unlock_attempts enable row level security;

create policy "Admins can view unlock attempts"
  on unlock_attempts for select
  to authenticated
  using (is_admin());

-- ── Redeem a code ────────────────────────────────────────────────────────
-- security definer so it can check student_unlock_settings and write to
-- code_unlocks/unlock_attempts even though students have no direct
-- read/write access to either table (same pattern as is_admin() below).
create or replace function redeem_student_code(input_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  settings_row student_unlock_settings;
  did_succeed boolean := false;
begin
  select * into settings_row from student_unlock_settings where id = 1;

  if settings_row.active
     and (settings_row.starts_at is null or now() >= settings_row.starts_at)
     and (settings_row.expires_at is null or now() <= settings_row.expires_at)
     and lower(trim(input_code)) = lower(trim(settings_row.code))
  then
    did_succeed := true;
    insert into code_unlocks (user_id, unlocked_at)
    values (auth.uid(), now())
    on conflict (user_id) do update set unlocked_at = now();
  end if;

  insert into unlock_attempts (code_entered, success, user_id)
  values (input_code, did_succeed, auth.uid());

  return did_succeed;
end;
$$;

grant execute on function redeem_student_code(text) to anon, authenticated;

-- ── Extend is_verified_student() to also accept a redeemed code ────────
-- Unchanged school-email branch; adds the code_unlocks check as an "or".
-- Anonymous sessions have no email, so the first branch is simply false
-- for them — no interaction between the two paths.
create or replace function is_verified_student()
returns boolean
language sql
security definer
set search_path = public
as $$
  select
    exists (
      select 1 from school_domains
      where active = true
        and domain = split_part(auth.email(), '@', 2)
    )
    or exists (
      select 1 from code_unlocks where user_id = auth.uid()
    );
$$;

-- ===== migration_v10 =====
-- migration_v10.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of everything before it (through migration_v9.sql).
-- Run it BEFORE deploying v18.

-- Multiple price options per product (e.g. watch: Basic box / Premium box).
-- Format: [{"label": "Basic box", "price": 1200}, {"label": "Premium box", "price": 1800}]
-- Empty array = product uses its normal single price.
alter table products
  add column if not exists price_options jsonb not null default '[]';

-- Deposit percentage shown at checkout, editable in /admin/settings.
alter table settings
  add column if not exists deposit_percent numeric(5,2) not null default 60;

alter table settings drop constraint if exists settings_deposit_percent_check;
alter table settings add constraint settings_deposit_percent_check
  check (deposit_percent >= 0 and deposit_percent <= 100);

-- ===== migration_v11 =====
-- migration_v11.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Safe to run once on top of everything before it (through migration_v10.sql).
-- Run it BEFORE deploying v21.

-- ── Checkout: minimum order total ──────────────────────────────────────
alter table settings
  add column if not exists minimum_order_total numeric(10,2) not null default 0;
alter table settings drop constraint if exists settings_minimum_order_total_check;
alter table settings add constraint settings_minimum_order_total_check
  check (minimum_order_total >= 0);
-- 0 = no minimum (checkout works exactly as before).

-- ── Orders: date added ──────────────────────────────────────────────────
alter table orders add column if not exists created_at timestamptz;
update orders
set created_at = coalesce((history->0->>'timestamp')::timestamptz, updated_at)
where created_at is null;
alter table orders alter column created_at set default now();
alter table orders alter column created_at set not null;

-- ── Product reviews ───────────────────────────────────────────────────
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  order_id text not null,
  customer_name text not null default 'Customer',
  rating int not null,
  comment text,
  created_at timestamptz not null default now()
);
alter table reviews drop constraint if exists reviews_rating_check;
alter table reviews add constraint reviews_rating_check check (rating between 1 and 5);
alter table reviews drop constraint if exists reviews_product_order_unique;
alter table reviews add constraint reviews_product_order_unique unique (product_id, order_id);

alter table reviews enable row level security;

create policy "Public can view reviews"
  on reviews for select using (true);

-- Checks an order number is real without exposing anything else about it.
create or replace function order_exists_for_review(order_id_input text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (select 1 from orders where upper(id) = upper(order_id_input));
$$;
grant execute on function order_exists_for_review(text) to anon, authenticated;

create policy "Anyone with a valid order number can add a review"
  on reviews for insert
  with check (order_exists_for_review(order_id));

create policy "Admins can delete reviews"
  on reviews for delete
  to authenticated
  using (is_admin());

-- ── Promo codes ───────────────────────────────────────────────────────
create table if not exists promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  promoter_name text not null default '',
  discount_type text not null default 'percent',
  discount_value numeric(10,2) not null,
  active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
alter table promo_codes drop constraint if exists promo_codes_type_check;
alter table promo_codes add constraint promo_codes_type_check
  check (discount_type in ('percent', 'fixed'));
alter table promo_codes drop constraint if exists promo_codes_value_check;
alter table promo_codes add constraint promo_codes_value_check
  check (discount_value > 0 and (discount_type <> 'percent' or discount_value <= 100));

-- Codes can't repeat, whatever the capitalisation.
create unique index if not exists promo_codes_code_unique on promo_codes (upper(code));

alter table promo_codes enable row level security;

-- Only you can see or change the list of codes.
create policy "Admins can view promo codes"
  on promo_codes for select to authenticated using (is_admin());
create policy "Admins can insert promo codes"
  on promo_codes for insert to authenticated with check (is_admin());
create policy "Admins can update promo codes"
  on promo_codes for update to authenticated using (is_admin());
create policy "Admins can delete promo codes"
  on promo_codes for delete to authenticated using (is_admin());

-- Customers can only check ONE exact code at a time; nobody can list codes.
create or replace function validate_promo_code(code_input text)
returns table (code text, promoter_name text, discount_type text, discount_value numeric)
language sql
security definer
set search_path = public
as $$
  select p.code, p.promoter_name, p.discount_type, p.discount_value
  from promo_codes p
  where upper(p.code) = upper(trim(code_input))
    and p.active = true
    and (p.expires_at is null or p.expires_at > now());
$$;
grant execute on function validate_promo_code(text) to anon, authenticated;

-- ===== migration_v12 =====
-- migration_v12.sql
-- Run this in Supabase: SQL Editor > New query > paste all > Run
-- Run it after migration_v11.sql, BEFORE deploying the update.

-- How many pictures a customer must pick on a product (1 = normal product).
alter table products
  add column if not exists pick_count int not null default 1;

alter table products drop constraint if exists products_pick_count_check;
alter table products add constraint products_pick_count_check
  check (pick_count between 1 and 20);

-- ===== migration_catalogs =====
-- migration_v11.sql
-- Run this in Supabase: Project > SQL Editor > New query > paste all > Run
-- Run order: migration_v10.sql first (price options and deposit), then this file.
-- Safe to run more than once. Skip this if you already ran it for v19.

-- 1. Product hiding
-- A hidden product is removed from every public page. Admins still see it
-- in /admin/products and can un-hide it.
alter table products
  add column if not exists hidden boolean not null default false;

-- Tighten the public read policies so hidden products are blocked by the
-- database itself, not only by the site code.
drop policy if exists "Public can view general products" on products;
create policy "Public can view general products"
  on products for select
  using (student_only = false and hidden = false);

drop policy if exists "Verified students can view student products" on products;
create policy "Verified students can view student products"
  on products for select
  to authenticated
  using (student_only = true and hidden = false and is_verified_student());

-- The existing "Admins can view all products" policy is left as is.

-- 2. Catalog buttons
-- One row per category button, plus one row for the "All Items" button.
create table if not exists catalog_tiles (
  id uuid primary key default gen_random_uuid(),
  category text unique
    references categories(name) on update cascade on delete cascade,
  is_all boolean not null default false,
  display_name text,
  image_url text,
  image_path text,
  sort_order integer not null default 0,
  visible boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint catalog_tiles_kind_check
    check ((is_all and category is null) or (not is_all and category is not null))
);

-- Only one "All Items" row can exist.
create unique index if not exists catalog_tiles_one_all
  on catalog_tiles (is_all) where is_all;

alter table catalog_tiles enable row level security;

drop policy if exists "Public can view catalog tiles" on catalog_tiles;
create policy "Public can view catalog tiles"
  on catalog_tiles for select
  using (true);

drop policy if exists "Admins can insert catalog tiles" on catalog_tiles;
create policy "Admins can insert catalog tiles"
  on catalog_tiles for insert
  to authenticated
  with check (is_admin());

drop policy if exists "Admins can update catalog tiles" on catalog_tiles;
create policy "Admins can update catalog tiles"
  on catalog_tiles for update
  to authenticated
  using (is_admin())
  with check (is_admin());

drop policy if exists "Admins can delete catalog tiles" on catalog_tiles;
create policy "Admins can delete catalog tiles"
  on catalog_tiles for delete
  to authenticated
  using (is_admin());

-- Seed: the All Items row, then one row for every category that exists now.
insert into catalog_tiles (is_all, sort_order)
values (true, 0)
on conflict do nothing;

insert into catalog_tiles (category, sort_order)
select name, (row_number() over (order by created_at))::int * 10
from categories
on conflict (category) do nothing;

-- Any category you add later gets its own button automatically, placed last.
create or replace function create_catalog_tile_for_category()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into catalog_tiles (category, sort_order)
  values (
    new.name,
    coalesce((select max(sort_order) from catalog_tiles where not is_all), 0) + 10
  )
  on conflict (category) do nothing;
  return new;
end;
$$;

drop trigger if exists categories_create_tile on categories;
create trigger categories_create_tile
  after insert on categories
  for each row execute function create_catalog_tile_for_category();

-- 3. Storage bucket for catalog button pictures
insert into storage.buckets (id, name, public)
values ('catalog-tiles', 'catalog-tiles', true)
on conflict (id) do nothing;

-- Limit what can be uploaded: images only, 2 MB max (the admin page
-- compresses pictures to well under this before upload).
update storage.buckets
set file_size_limit = 2097152,
    allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png']
where id = 'catalog-tiles';

drop policy if exists "Public can view catalog tile images" on storage.objects;
create policy "Public can view catalog tile images"
  on storage.objects for select
  using (bucket_id = 'catalog-tiles');

drop policy if exists "Admins can upload catalog tile images" on storage.objects;
create policy "Admins can upload catalog tile images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'catalog-tiles' and public.is_admin());

drop policy if exists "Admins can update catalog tile images" on storage.objects;
create policy "Admins can update catalog tile images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'catalog-tiles' and public.is_admin());

drop policy if exists "Admins can delete catalog tile images" on storage.objects;
create policy "Admins can delete catalog tile images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'catalog-tiles' and public.is_admin());

-- ===== Your shop details =====
update settings set site_name='My Store', whatsapp_number='26772885122',
  hero_headline='MY STORE', hero_location='Botswana',
  hero_subtitle='Quality picks, ordered easily on WhatsApp.',
  instagram_url='', tiktok_url='https://www.tiktok.com/@kwakaparing.com' where id=1;

-- ===== Only admins may read or change suggestions =====
drop policy if exists "Authenticated users can view suggestions" on suggestions;
create policy "Admins can view suggestions" on suggestions for select using (is_admin());
drop policy if exists "Authenticated users can update suggestions" on suggestions;
create policy "Admins can update suggestions" on suggestions for update using (is_admin());
drop policy if exists "Authenticated users can delete suggestions" on suggestions;
create policy "Admins can delete suggestions" on suggestions for delete using (is_admin());
drop policy if exists "Authenticated users can view suggestion images" on storage.objects;
create policy "Admins can view suggestion images" on storage.objects for select using (bucket_id = 'suggestion-images' and is_admin());
drop policy if exists "Authenticated users can delete suggestion images" on storage.objects;
create policy "Admins can delete suggestion images" on storage.objects for delete using (bucket_id = 'suggestion-images' and is_admin());
