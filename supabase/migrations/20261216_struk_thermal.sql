-- ============================================================
-- Migrasi aman (non-destruktif): Dukungan Struk Thermal 80mm
-- - Menambahkan paid_amount pada orders (default 0).
-- - Menambahkan tagline pada laundries (opsional, untuk header struk).
-- - Memperbarui get_public_nota agar mengembalikan no. telp pelanggan,
--   nominal bayar (paid_amount), tagline laundry, dan nama kasir.
-- Jalankan manual di Supabase -> SQL Editor setelah ditinjau.
-- ============================================================

alter table public.orders
  add column if not exists paid_amount numeric(14, 2) not null default 0 check (paid_amount >= 0);

alter table public.laundries
  add column if not exists tagline text not null default 'Bersih, Rapi & Harga Terjangkau';

create or replace function public.get_public_nota(p_token text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'laundry_name', l.name,
    'laundry_code', l.code,
    'laundry_tagline', l.tagline,
    'laundry_logo', l.logo_url,
    'laundry_phone', l.phone,
    'laundry_address', l.address,
    'laundry_contact', l.contact_info,
    'customer_name', c.name,
    'customer_phone', c.phone,
    'order_number', o.order_number,
    'status', o.status,
    'payment_status', o.payment_status,
    'total', o.total,
    'paid_amount', o.paid_amount,
    'cashier_name', coalesce((
      select p.name
      from public.profiles p
      where p.id = o.created_by
      limit 1
    ), 'Kasir'),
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
