-- ============================================================
-- Migrasi aman: Generator Nomor Nota RR46-YYYYMMDD-XXX
-- Tidak mengubah nomor nota transaksi lama (LDR-...) yang sudah ada.
-- ============================================================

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

  -- Kunci transaksi per laundry dan tanggal agar tidak terjadi duplikasi saat bersamaan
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
