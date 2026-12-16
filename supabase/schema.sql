-- ============================================================
-- LaundryKu — skema database Supabase (Postgres)
-- Cara pakai: buka Supabase -> SQL Editor -> tempel semua isi
-- file ini -> Run. Aman dijalankan ulang (idempotent sebisa mungkin).
--
-- Rancangan keamanan:
-- * Multi-tenant: semua tabel bisnis punya laundry_id.
-- * RLS aktif di semua tabel. Kasir yang login hanya bisa
--   mengakses data laundry-nya sendiri (lewat tabel profiles).
-- * Nota publik TIDAK dibuka lewat policy select untuk anon.
--   Pelanggan membuka /nota/[token]; aplikasi memanggil fungsi
--   get_public_nota(token) (SECURITY DEFINER) yang hanya
--   mengembalikan satu nota yang tokennya cocok persis.
--   Token acak 32 karakter hex (128-bit) sehingga tidak bisa
--   ditebak, dan data order lain tidak pernah terekspos.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- Tabel ----------
create table if not exists public.laundries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null default 'RR46' check (code ~ '^[A-Z0-9]{2,10}$'),
  logo_url text not null default '',
  phone text not null default '',
  address text not null default '',
  contact_info text not null default '',
  created_at timestamptz not null default now()
);

alter table public.laundries add column if not exists code text not null default 'RR46';
alter table public.laundries add column if not exists logo_url text not null default '';
alter table public.laundries add column if not exists contact_info text not null default '';
alter table public.laundries drop constraint if exists laundries_code_check;
alter table public.laundries add constraint laundries_code_check check (code ~ '^[A-Z0-9]{2,10}$');
create unique index if not exists idx_laundries_code_unique on public.laundries (upper(code));

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  laundry_id uuid not null references public.laundries (id) on delete cascade,
  name text not null default 'Kasir',
  role text not null default 'kasir' check (role in ('pemilik', 'kasir')),
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  laundry_id uuid not null references public.laundries (id) on delete cascade,
  name text not null,
  category text not null default 'cuci_komplit',
  duration_label text not null default '',
  duration_days int not null default 2,
  min_qty numeric(10, 2) not null default 1 check (min_qty >= 0),
  unit text not null default 'kg' check (char_length(trim(unit)) > 0),
  price numeric(14, 2) not null default 0 check (price >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- Migrasi aman jika tabel services sudah ada sebelumnya
alter table public.services add column if not exists category text not null default 'cuci_komplit';
alter table public.services add column if not exists duration_label text not null default '';
alter table public.services add column if not exists duration_days int not null default 2;
alter table public.services add column if not exists min_qty numeric(10, 2) not null default 1;
alter table public.services drop constraint if exists services_unit_check;
alter table public.services add constraint services_unit_check check (char_length(trim(unit)) > 0);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  laundry_id uuid not null references public.laundries (id) on delete cascade,
  name text not null,
  phone text not null,
  created_at timestamptz not null default now(),
  unique (laundry_id, phone)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  laundry_id uuid not null references public.laundries (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  order_number text not null,
  status text not null default 'diterima'
    check (status in ('diterima', 'proses', 'selesai', 'diambil')),
  payment_status text not null default 'belum_lunas'
    check (payment_status in ('belum_lunas', 'lunas')),
  total numeric(14, 2) not null default 0 check (total >= 0),
  estimated_done date,
  notes text not null default '',
  public_token text not null unique
    default encode(gen_random_bytes(16), 'hex'),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (laundry_id, order_number)
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  laundry_id uuid not null references public.laundries (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  service_id uuid references public.services (id) on delete set null,
  service_name text not null,
  unit text not null default 'kg',
  qty numeric(10, 2) not null check (qty > 0),
  price numeric(14, 2) not null check (price >= 0),
  subtotal numeric(14, 2) not null check (subtotal >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_laundry_created
  on public.orders (laundry_id, created_at desc);
create index if not exists idx_orders_laundry_status
  on public.orders (laundry_id, status);
create index if not exists idx_order_items_order
  on public.order_items (order_id);
create index if not exists idx_services_laundry
  on public.services (laundry_id, is_active, sort_order);
create index if not exists idx_customers_laundry
  on public.customers (laundry_id);

-- updated_at otomatis untuk orders
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- ---------- Helper: laundry milik user yang sedang login ----------
create or replace function public.current_laundry_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select laundry_id from public.profiles where id = auth.uid();
$$;

-- ---------- RLS ----------
alter table public.laundries   enable row level security;
alter table public.profiles    enable row level security;
alter table public.services    enable row level security;
alter table public.customers   enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- laundries: kasir hanya melihat & mengubah laundry-nya
drop policy if exists laundries_select on public.laundries;
create policy laundries_select on public.laundries
  for select to authenticated
  using (id = public.current_laundry_id());

drop policy if exists laundries_update on public.laundries;
create policy laundries_update on public.laundries
  for update to authenticated
  using (id = public.current_laundry_id())
  with check (id = public.current_laundry_id());

-- profiles: user hanya melihat profilnya sendiri
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid());

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and laundry_id = public.current_laundry_id());

-- Tabel bisnis: akses penuh hanya untuk laundry sendiri
do $$
declare t text;
begin
  foreach t in array array['services', 'customers', 'orders', 'order_items']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (laundry_id = public.current_laundry_id())',
      t || '_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (laundry_id = public.current_laundry_id())',
      t || '_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (laundry_id = public.current_laundry_id()) with check (laundry_id = public.current_laundry_id())',
      t || '_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (laundry_id = public.current_laundry_id())',
      t || '_delete', t);
  end loop;
end;
$$;

-- ---------- Nota publik lewat token ----------
-- Satu-satunya jalan anon membaca data: fungsi ini, dan hanya
-- satu nota yang tokennya cocok persis. Field yang dikembalikan
-- dibatasi seperlunya untuk nota pelanggan.
create or replace function public.get_public_nota(p_token text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'laundry_name', l.name,
    'laundry_code', l.code,
    'laundry_logo', l.logo_url,
    'laundry_phone', l.phone,
    'laundry_address', l.address,
    'laundry_contact', l.contact_info,
    'customer_name', c.name,
    'order_number', o.order_number,
    'status', o.status,
    'payment_status', o.payment_status,
    'total', o.total,
    'estimated_done', o.estimated_done,
    'notes', o.notes,
    'created_at', o.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'service_name', i.service_name,
        'unit', i.unit,
        'qty', i.qty,
        'price', i.price,
        'subtotal', i.subtotal
      ) order by i.created_at)
      from public.order_items i
      where i.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  join public.laundries l on l.id = o.laundry_id
  join public.customers c on c.id = o.customer_id
  where o.public_token = p_token
  limit 1;
$$;

revoke all on function public.get_public_nota(text) from public;
grant execute on function public.get_public_nota(text) to anon, authenticated;

-- ---------- Generator nomor nota RR46-YYYYMMDD-XXX ----------
create or replace function public.generate_rr46_order_number(
  p_laundry_id uuid,
  p_ymd text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ymd text := regexp_replace(coalesce(p_ymd, ''), '[^0-9]', '', 'g');
  v_max int;
begin
  if auth.uid() is null or p_laundry_id <> public.current_laundry_id() then
    raise exception 'Akses tidak diizinkan';
  end if;

  if length(v_ymd) <> 8 then
    v_ymd := to_char(now() at time zone 'Asia/Makassar', 'YYYYMMDD');
  end if;

  perform pg_advisory_xact_lock(hashtext(p_laundry_id::text || ':RR46:' || v_ymd));

  select coalesce(max((substring(order_number from ('^RR46-' || v_ymd || '-([0-9]+)$')))::int), 0)
    into v_max
    from public.orders
   where laundry_id = p_laundry_id
     and order_number like ('RR46-' || v_ymd || '-%');

  return 'RR46-' || v_ymd || '-' || lpad((v_max + 1)::text, 3, '0');
end;
$$;

revoke all on function public.generate_rr46_order_number(uuid, text) from public;
grant execute on function public.generate_rr46_order_number(uuid, text) to authenticated;

-- ---------- Generator nomor nota dinamis {KODE}-YYYYMMDD-XXX ----------
create or replace function public.generate_order_number(
  p_laundry_id uuid,
  p_ymd text,
  p_prefix text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ymd text := regexp_replace(coalesce(p_ymd, ''), '[^0-9]', '', 'g');
  v_db_code text;
  v_prefix text;
  v_max int;
begin
  if auth.uid() is null or p_laundry_id <> public.current_laundry_id() then
    raise exception 'Akses tidak diizinkan';
  end if;

  if length(v_ymd) <> 8 then
    v_ymd := to_char(now() at time zone 'Asia/Makassar', 'YYYYMMDD');
  end if;

  select upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'))
    into v_db_code
    from public.laundries
   where id = p_laundry_id;

  v_prefix := coalesce(
    nullif(v_db_code, ''),
    nullif(upper(regexp_replace(coalesce(p_prefix, ''), '[^A-Za-z0-9]', '', 'g')), ''),
    'RR46'
  );

  perform pg_advisory_xact_lock(hashtext(p_laundry_id::text || ':' || v_prefix || ':' || v_ymd));

  select coalesce(max((substring(order_number from ('^' || v_prefix || '-' || v_ymd || '-([0-9]+)$')))::int), 0)
    into v_max
    from public.orders
   where laundry_id = p_laundry_id
     and order_number like (v_prefix || '-' || v_ymd || '-%');

  return v_prefix || '-' || v_ymd || '-' || lpad((v_max + 1)::text, 3, '0');
end;
$$;

revoke all on function public.generate_order_number(uuid, text, text) from public;
grant execute on function public.generate_order_number(uuid, text, text) to authenticated;

-- ---------- Storage logo laundry ----------
insert into storage.buckets (id, name, public)
values ('laundry-logos', 'laundry-logos', true)
on conflict (id) do nothing;

grant execute on function public.current_laundry_id() to authenticated;

drop policy if exists laundry_logos_select on storage.objects;
create policy laundry_logos_select on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'laundry-logos');

drop policy if exists laundry_logos_insert on storage.objects;
create policy laundry_logos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'laundry-logos'
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower((storage.foldername(name))[1]) = lower(p.laundry_id::text)
    )
  );

drop policy if exists laundry_logos_update on storage.objects;
create policy laundry_logos_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'laundry-logos'
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower((storage.foldername(name))[1]) = lower(p.laundry_id::text)
    )
  )
  with check (
    bucket_id = 'laundry-logos'
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower((storage.foldername(name))[1]) = lower(p.laundry_id::text)
    )
  );

drop policy if exists laundry_logos_delete on storage.objects;
create policy laundry_logos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'laundry-logos'
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower((storage.foldername(name))[1]) = lower(p.laundry_id::text)
    )
  );

-- ============================================================
-- SEED CONTOH — BUKAN data asli. Ganti nama laundry, nomor WA,
-- dan harga layanan di halaman Pengaturan setelah login,
-- atau ubah nilai di bawah sebelum menjalankan.
-- ============================================================
insert into public.laundries (id, name, code, phone, address)
values (
  '11111111-1111-1111-1111-111111111111',
  'RR46 Laundry',
  'RR46',
  '08xxxxxxxxxx',
  'Alamat laundry'
)
on conflict (id) do nothing;

insert into public.services (laundry_id, name, category, duration_label, duration_days, min_qty, unit, price, sort_order)
select '11111111-1111-1111-1111-111111111111', v.name, v.category, v.duration_label, v.duration_days, v.min_qty, v.unit, v.price, v.sort_order
from (values
  ('Cuci Komplit · 3 Hari', 'cuci_komplit', '3 Hari', 3, 3.0, 'kg',  8000, 1),
  ('Cuci Komplit · 2 Hari', 'cuci_komplit', '2 Hari', 2, 3.0, 'kg',  7000, 2),
  ('Cuci Komplit · 1 Hari', 'cuci_komplit', '1 Hari', 1, 1.0, 'kg', 15000, 3),
  ('Cuci Komplit · Kilat',  'cuci_komplit', 'Kilat',  0, 1.0, 'kg', 15000, 4),
  ('Cuci Lipat · 3 Hari',   'cuci_lipat',   '3 Hari', 3, 3.0, 'kg',  6000, 5),
  ('Cuci Lipat · 2 Hari',   'cuci_lipat',   '2 Hari', 2, 3.0, 'kg',  5000, 6),
  ('Cuci Lipat · 1 Hari',   'cuci_lipat',   '1 Hari', 1, 1.0, 'kg', 10000, 7),
  ('Cuci Lipat · Kilat',    'cuci_lipat',   'Kilat',  0, 1.0, 'kg', 12000, 8),
  ('Cuci Setrika · 3 Hari', 'cuci_setrika', '3 Hari', 3, 3.0, 'kg',  7000, 9),
  ('Cuci Setrika · 2 Hari', 'cuci_setrika', '2 Hari', 2, 3.0, 'kg',  6000, 10),
  ('Cuci Setrika · 1 Hari', 'cuci_setrika', '1 Hari', 1, 1.0, 'kg', 12000, 11),
  ('Cuci Setrika · Kilat',  'cuci_setrika', 'Kilat',  0, 1.0, 'kg', 14000, 12),
  ('Laundry Sepatu',        'sepatu',       '2 Hari', 2, 1.0, 'pasang', 35000, 13),
  ('Laundry Karpet',        'karpet',       '3 Hari', 3, 1.0, 'm2',     20000, 14),
  ('Laundry Tas',           'tas',          '2 Hari', 2, 1.0, 'pcs',    30000, 15),
  ('Laundry Bed Cover',     'bed_cover',    '2 Hari', 2, 1.0, 'pcs',    25000, 16),
  ('Laundry Boneka',        'boneka',       '2 Hari', 2, 1.0, 'pcs',    20000, 17)
) as v(name, category, duration_label, duration_days, min_qty, unit, price, sort_order)
where not exists (
  select 1 from public.services s
  where s.laundry_id = '11111111-1111-1111-1111-111111111111'
);

-- ============================================================
-- LANGKAH TERAKHIR (manual, setelah membuat user kasir):
-- 1. Supabase -> Authentication -> Users -> Add user
--    (isi email + password kasir, centang auto-confirm).
-- 2. Salin UUID user tersebut, lalu jalankan perintah ini
--    dengan UUID yang benar (hapus tanda -- di depannya):
--
-- insert into public.profiles (id, laundry_id, name, role)
-- values ('GANTI-DENGAN-UUID-USER-KASIR',
--         '11111111-1111-1111-1111-111111111111',
--         'Kasir', 'pemilik')
-- on conflict (id) do update set laundry_id = excluded.laundry_id;
-- ============================================================
