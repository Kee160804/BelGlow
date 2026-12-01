-- Seller listings are live immediately. Admins retain oversight and can remove
-- any listing through the existing admin product policy.
begin;

update public.products
set status = 'active',
    review_status = 'approved',
    rejection_reason = null,
    submitted_at = coalesce(submitted_at, now()),
    reviewed_at = coalesce(reviewed_at, now()),
    updated_at = now()
where seller_store_id is not null
  and status <> 'active';

update public.products
set review_status = 'approved',
    rejection_reason = null,
    reviewed_at = coalesce(reviewed_at, now()),
    updated_at = now()
where seller_store_id is not null
  and review_status <> 'approved';

create or replace function public.create_seller_product_v2(
  product_name text,
  product_short_description text,
  product_description text,
  category_slug text,
  product_ingredients text,
  product_usage_instructions text,
  product_attributes jsonb,
  compare_price_cents bigint,
  product_variants jsonb,
  submit_for_review boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  store_row public.seller_stores%rowtype;
  target_category_id uuid;
  location_id uuid;
  new_product_id uuid := gen_random_uuid();
  new_variant_id uuid;
  product_slug text;
  sku_value text;
  variant_row jsonb;
  variant_index integer := 0;
  variant_name text;
  variant_price bigint;
  variant_quantity integer;
  base_price bigint := 0;
begin
  if actor_id is null then raise exception 'Authentication required'; end if;
  if length(trim(product_name)) < 2 or length(product_name) > 160 then raise exception 'Product name must be 2 to 160 characters'; end if;
  if jsonb_typeof(product_variants) <> 'array' or jsonb_array_length(product_variants) < 1 or jsonb_array_length(product_variants) > 50 then raise exception 'Add between 1 and 50 product options'; end if;

  select store.* into store_row from public.seller_stores store
  where store.owner_id = actor_id and store.status = 'approved' for update;
  if not found then raise exception 'An approved seller store is required'; end if;

  if exists (select 1 from public.products product where product.seller_store_id = store_row.id and lower(trim(product.name)) = lower(trim(product_name))) then
    raise exception 'You already have a product with this name. Edit the existing listing instead.';
  end if;
  select category.id into target_category_id from public.categories category where category.slug = create_seller_product_v2.category_slug and category.is_active;
  if target_category_id is null then raise exception 'Choose a valid active category'; end if;
  select location.id into location_id from public.inventory_locations location where location.is_active order by location.created_at limit 1;
  if location_id is null then raise exception 'No active inventory location is configured'; end if;

  for variant_row in select value from jsonb_array_elements(product_variants) loop
    variant_price := (variant_row->>'price_cents')::bigint;
    variant_quantity := (variant_row->>'quantity')::integer;
    if variant_price <= 0 or variant_quantity < 0 or variant_quantity > 100000 then raise exception 'Each option needs a valid price and stock quantity'; end if;
    if base_price = 0 or variant_price < base_price then base_price := variant_price; end if;
  end loop;
  if compare_price_cents is not null and compare_price_cents < base_price then raise exception 'The original price cannot be lower than the selling price'; end if;

  product_slug := trim(both '-' from regexp_replace(lower(trim(product_name)), '[^a-z0-9]+', '-', 'g')) || '-' || left(new_product_id::text, 8);
  insert into public.products (id, seller_store_id, name, slug, short_description, description, status, review_status, base_price_cents, compare_at_price_cents, currency, ingredients, usage_instructions, attributes)
  values (new_product_id, store_row.id, trim(product_name), product_slug, nullif(trim(product_short_description), ''), nullif(trim(product_description), ''), 'active', 'approved', base_price, compare_price_cents, 'BZD', nullif(trim(product_ingredients), ''), nullif(trim(product_usage_instructions), ''), coalesce(product_attributes, '{}'::jsonb));
  insert into public.product_categories (product_id, category_id, is_primary) values (new_product_id, target_category_id, true);

  for variant_row in select value from jsonb_array_elements(product_variants) loop
    variant_index := variant_index + 1;
    new_variant_id := gen_random_uuid();
    variant_name := coalesce(nullif(trim(variant_row->>'name'), ''), 'Default');
    variant_price := (variant_row->>'price_cents')::bigint;
    variant_quantity := (variant_row->>'quantity')::integer;
    sku_value := 'BG-' || upper(left(replace(new_product_id::text, '-', ''), 10)) || '-' || lpad(variant_index::text, 2, '0');
    insert into public.product_variants (id, product_id, sku, name, price_cents, attributes, sort_order) values (new_variant_id, new_product_id, sku_value, variant_name, variant_price, jsonb_build_object('size', variant_name), variant_index - 1);
    insert into public.inventory_levels (variant_id, location_id, quantity_on_hand, reorder_point) values (new_variant_id, location_id, variant_quantity, 5);
  end loop;
  return new_product_id;
end;
$$;

revoke execute on function public.create_seller_product_v2(text, text, text, text, text, text, jsonb, bigint, jsonb, boolean) from public, anon;
grant execute on function public.create_seller_product_v2(text, text, text, text, text, text, jsonb, bigint, jsonb, boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
