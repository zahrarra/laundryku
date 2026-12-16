-- ============================================================
-- Migrasi aman: Katalog Layanan Terstruktur, Durasi & Minimum Berat
-- Kompatibel dengan data order dan layanan lama.
-- Jalankan di Supabase -> SQL Editor (aman dijalankan ulang).
-- ============================================================

-- 1. Tambah kolom katalog & aturan harga ke tabel services
alter table public.services
  add column if not exists category text not null default 'cuci_komplit';

alter table public.services
  add column if not exists duration_label text not null default '';

alter table public.services
  add column if not exists duration_days int not null default 2;

alter table public.services
  add column if not exists min_qty numeric(10, 2) not null default 1;

-- 2. Izinkan satuan fleksibel untuk layanan non-kiloan (pasang, m2, set, pcs, kg, dll.)
alter table public.services
  drop constraint if exists services_unit_check;

alter table public.services
  add constraint services_unit_check check (char_length(trim(unit)) > 0);

-- 3. Tambah index kategori layanan
create index if not exists idx_services_laundry_category
  on public.services (laundry_id, category, is_active, sort_order);

-- 4. Petakan data layanan lama agar kompatibel (hanya jika belum punya duration_label)
update public.services
set
  category = case
    when lower(name) like '%komplit%' then 'cuci_komplit'
    when lower(name) like '%lipat%' then 'cuci_lipat'
    when lower(name) like '%setrika%' then 'cuci_setrika'
    when lower(name) like '%sepatu%' then 'sepatu'
    when lower(name) like '%karpet%' then 'karpet'
    when lower(name) like '%tas%' then 'tas'
    when lower(name) like '%bed%cover%' or lower(name) like '%bedcover%' then 'bed_cover'
    when lower(name) like '%boneka%' then 'boneka'
    when unit = 'kg' then 'cuci_komplit'
    else 'lainnya'
  end
where category = 'cuci_komplit' and unit <> 'kg';
