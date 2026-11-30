-- Add jewelry departments and seller-facing subcategories to the shared
-- marketplace catalog. Existing categories and product assignments remain intact.

insert into public.categories (name, slug, description, sort_order, is_active)
values
  ('Gold Jewelry', 'gold-jewelry', 'Gold jewelry, with the gold content or finish stated clearly on each product.', 180, true),
  ('Silver Jewelry', 'silver-jewelry', 'Silver jewelry in solid, sterling, plated, and silver-finish options.', 190, true),
  ('Other Metal Jewelry', 'other-metal-jewelry', 'Jewelry made with stainless steel, titanium, brass, copper, and other metals.', 200, true),
  ('Gemstones & Pearls', 'gemstones-pearls', 'Jewelry featuring diamonds, colored stones, birthstones, or pearls.', 210, true),
  ('Jewelry by Type', 'jewelry-by-type', 'Browse jewelry by the piece or accessory type.', 220, true)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  is_active = true;

with subcategories(parent_slug, name, slug, description, sort_order) as (
  values
    ('gold-jewelry', 'Solid Gold', 'solid-gold-jewelry', 'Solid gold jewelry. Sellers should state the karat and gold content.', 10),
    ('gold-jewelry', '14K Gold', '14k-gold-jewelry', 'Jewelry made with 14-karat gold; state whether solid, filled, or plated.', 20),
    ('gold-jewelry', '18K Gold', '18k-gold-jewelry', 'Jewelry made with 18-karat gold; state whether solid, filled, or plated.', 30),
    ('gold-jewelry', 'Gold Filled', 'gold-filled-jewelry', 'Jewelry with a mechanically bonded gold layer; describe the material accurately.', 40),
    ('gold-jewelry', 'Gold Vermeil', 'gold-vermeil-jewelry', 'Gold vermeil jewelry; list the base metal and gold details in the product description.', 50),
    ('gold-jewelry', 'Gold Plated', 'gold-plated-jewelry', 'Jewelry with a gold-plated finish; list the base metal when known.', 60),
    ('gold-jewelry', 'Brazilian Gold', 'brazilian-gold-jewelry', 'Use this label only when it matches the supplier’s product description; state the actual composition and finish.', 70),

    ('silver-jewelry', 'Sterling Silver', 'sterling-silver-jewelry', 'Sterling silver jewelry, commonly marked 925.', 10),
    ('silver-jewelry', 'Fine Silver', 'fine-silver-jewelry', 'Fine silver jewelry; state the verified silver content.', 20),
    ('silver-jewelry', 'Silver Plated', 'silver-plated-jewelry', 'Jewelry with a silver-plated finish; list the base metal when known.', 30),
    ('silver-jewelry', 'Silver-Finish Stainless Steel', 'silver-finish-stainless-steel-jewelry', 'Stainless steel jewelry with a silver-colored finish.', 40),

    ('other-metal-jewelry', 'Stainless Steel', 'stainless-steel-jewelry', 'Durable jewelry made from stainless steel.', 10),
    ('other-metal-jewelry', 'Titanium', 'titanium-jewelry', 'Lightweight jewelry made from titanium.', 20),
    ('other-metal-jewelry', 'Brass', 'brass-jewelry', 'Jewelry made from brass; mention any additional plating or finish.', 30),
    ('other-metal-jewelry', 'Copper', 'copper-jewelry', 'Jewelry made from copper; mention any additional plating or finish.', 40),

    ('gemstones-pearls', 'Diamond', 'diamond-jewelry', 'Jewelry featuring diamonds; include relevant sourcing and grading details.', 10),
    ('gemstones-pearls', 'Colored Gemstones', 'colored-gemstone-jewelry', 'Jewelry featuring colored gemstones; identify stones and treatments when known.', 20),
    ('gemstones-pearls', 'Birthstone Jewelry', 'birthstone-jewelry', 'Jewelry featuring birthstones or stones associated with a birth month.', 30),
    ('gemstones-pearls', 'Freshwater Pearls', 'freshwater-pearl-jewelry', 'Jewelry featuring freshwater pearls.', 40),
    ('gemstones-pearls', 'Imitation Stones', 'imitation-stone-jewelry', 'Jewelry featuring imitation or simulated stones.', 50),

    ('jewelry-by-type', 'Necklaces', 'necklaces', 'Chains, pendants, chokers, and other necklaces.', 10),
    ('jewelry-by-type', 'Earrings', 'earrings', 'Studs, hoops, drops, cuffs, and other earrings.', 20),
    ('jewelry-by-type', 'Bracelets', 'bracelets', 'Bangles, cuffs, chains, and other bracelets.', 30),
    ('jewelry-by-type', 'Rings', 'rings', 'Fashion, engagement, and other rings.', 40),
    ('jewelry-by-type', 'Anklets', 'anklets', 'Chains and other jewelry worn around the ankle.', 50),
    ('jewelry-by-type', 'Body Jewelry', 'body-jewelry', 'Jewelry designed for piercings and other body placements.', 60),
    ('jewelry-by-type', 'Jewelry Sets', 'jewelry-sets', 'Coordinated jewelry pieces sold together.', 70)
)
insert into public.categories (parent_id, name, slug, description, sort_order, is_active)
select parent.id, child.name, child.slug, child.description, child.sort_order, true
from subcategories child
join public.categories parent on parent.slug = child.parent_slug
on conflict (slug) do update set
  parent_id = excluded.parent_id,
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  is_active = true;
