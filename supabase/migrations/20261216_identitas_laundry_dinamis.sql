-- ============================================================
-- Migrasi aman (non-destruktif): Identitas Laundry Dinamis + Storage Logo
-- - Tidak menghapus atau mengubah data transaksi/nota lama.
-- - Default identitas awal: RR46 Laundry (kode: RR46).
-- Jalankan manual di Supabase -> SQL Editor setelah ditinjau.
-- ============================================================

-- 1. Tambah kolom identitas dinamis pada public.laundries
alter table public.laundries
  add column if not exists code text not null default 'RR46';

alter table public.laundries
  add column if not exists logo_url text not null default '';

alter table public.laundries
  add column if not exists contact_info text not null default '';

-- Normalisasi hanya jika ada nilai code kosong/huruf kecil
update public.laundries
set code = upper(regexp_replace(coalesce(nullif(trim(code), ''), 'RR46'), '[^A-Za-z0-9]', '', 'g'))
where code is null or trim(code) = '' or code <> upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g'));

-- Ganti hanya nama placeholder contoh lama agar default awal menjadi RR46 Laundry
update public.laundries
set name = 'RR46 Laundry'
where name = 'Laundry Contoh (ganti di Pengaturan)';

alter table public.laundries
  drop constraint if exists laundries_code_check;

alter table public.laundries
  add constraint laundries_code_check check (code ~ '^[A-Z0-9]{2,10}$');

create unique index if not exists idx_laundries_code_unique
  on public.laundries (upper(code));

-- 2. Perbarui fungsi nota publik agar mengembalikan logo, kode, dan kontak laundry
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

-- 3. Generator nomor nota dinamis {KODE_LAUNDRY}-YYYYMMDD-XXX (aman dari duplikasi bersamaan)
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

  -- Kunci transaksi per laundry, prefix, dan tanggal agar aman dari duplikat paralel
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

-- 4. Bucket Supabase Storage untuk menyimpan logo laundry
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
