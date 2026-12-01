-- Add jewelry-piece type subcategories beneath both Gold Jewelry and Silver Jewelry.
-- Existing categories and product assignments remain unchanged.

begin;

with subcategories(parent_slug, name, slug, description, sort_order) as (
  values
    ('gold-jewelry', 'Earrings', 'gold-earrings', 'Gold earrings including studs, hoops, drops, and cuffs.', 80),
    ('gold-jewelry', 'Bracelets', 'gold-bracelets', 'Gold bracelets including bangles, cuffs, and chain bracelets.', 90),
    ('gold-jewelry', 'Chains', 'gold-chains', 'Gold chains, links, chokers, and chain-style necklaces.', 100),
    ('gold-jewelry', 'Anklets', 'gold-anklets', 'Gold anklets and ankle chains.', 110),
    ('gold-jewelry', 'Rings', 'gold-rings', 'Gold fashion, engagement, wedding, and statement rings.', 120),
    ('gold-jewelry', 'Necklaces', 'gold-necklaces', 'Gold necklaces, pendants, and chokers.', 130),
    ('gold-jewelry', 'Jewelry Sets', 'gold-jewelry-sets', 'Matching gold jewelry pieces sold together.', 140),

    ('silver-jewelry', 'Earrings', 'silver-earrings', 'Silver earrings including studs, hoops, drops, and cuffs.', 80),
    ('silver-jewelry', 'Bracelets', 'silver-bracelets', 'Silver bracelets including bangles, cuffs, and chain bracelets.', 90),
    ('silver-jewelry', 'Chains', 'silver-chains', 'Silver chains, links, chokers, and chain-style necklaces.', 100),
    ('silver-jewelry', 'Anklets', 'silver-anklets', 'Silver anklets and ankle chains.', 110),
    ('silver-jewelry', 'Rings', 'silver-rings', 'Silver fashion, engagement, wedding, and statement rings.', 120),
    ('silver-jewelry', 'Necklaces', 'silver-necklaces', 'Silver necklaces, pendants, and chokers.', 130),
    ('silver-jewelry', 'Jewelry Sets', 'silver-jewelry-sets', 'Matching silver jewelry pieces sold together.', 140)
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

commit;
