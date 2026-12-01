-- Let administrators remove a seller listing and explain the removal in the
-- seller's in-app notifications feed in the same transaction.
create or replace function public.admin_remove_seller_product(
  target_product_id uuid,
  removal_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  product_row public.products%rowtype;
  owner_id uuid;
  reason text := nullif(left(trim(coalesce(removal_reason, '')), 1000), '');
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  if reason is null then raise exception 'A removal reason is required'; end if;

  select product, store.owner_id
    into product_row, owner_id
  from public.products product
  join public.seller_stores store on store.id = product.seller_store_id
  where product.id = target_product_id
  for update;
  if not found then raise exception 'Seller product not found'; end if;

  delete from public.products where id = target_product_id;
  insert into public.notifications(user_id, kind, title, body, href)
  values (
    owner_id,
    'product_removed',
    'Product removed from your store',
    product_row.name || ' was removed by BelGlow administration. Reason: ' || reason,
    '/dashboard/products'
  );
end;
$$;

revoke execute on function public.admin_remove_seller_product(uuid, text) from public, anon;
grant execute on function public.admin_remove_seller_product(uuid, text) to authenticated;
notify pgrst, 'reload schema';
