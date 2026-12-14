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
  phone text not null default '',
  address text not null default '',
  created_at timestamptz not null default now()
);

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
  unit text not null default 'kg' check (unit in ('kg', 'pcs')),
  price numeric(14, 2) not null default 0 check (price >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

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
    'laundry_phone', l.phone,
    'laundry_address', l.address,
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

-- ============================================================
-- SEED CONTOH — BUKAN data asli. Ganti nama laundry, nomor WA,
-- dan harga layanan di halaman Pengaturan setelah login,
-- atau ubah nilai di bawah sebelum menjalankan.
-- ============================================================
insert into public.laundries (id, name, phone, address)
values (
  '11111111-1111-1111-1111-111111111111',
  'Laundry Contoh (ganti di Pengaturan)',
  '08xxxxxxxxxx',
  'Alamat contoh'
)
on conflict (id) do nothing;

insert into public.services (laundry_id, name, unit, price, sort_order)
select '11111111-1111-1111-1111-111111111111', v.name, v.unit, v.price, v.sort_order
from (values
  ('Cuci Kiloan',   'kg',  6000, 1),
  ('Cuci + Setrika','kg',  8000, 2),
  ('Setrika Saja',  'kg',  5000, 3),
  ('Cuci Satuan',   'pcs', 10000, 4)
) as v(name, unit, price, sort_order)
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
