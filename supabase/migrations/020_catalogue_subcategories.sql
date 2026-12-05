begin;

insert into public.categories(category_name,slug,parent_category_id)
select child.name,child.slug,parent.category_id
from (values
 ('iPhone Covers','iphone-covers','pouches-covers'),
 ('iPhone Pouches','iphone-pouches','pouches-covers'),
 ('Chargers','chargers','charging'),
 ('Charging Cables','charging-cables','charging')
) child(name,slug,parent_slug)
join public.categories parent on parent.slug=child.parent_slug
on conflict (slug) do nothing;

update public.products p set category_id=child.category_id
from (values
 ('shockproof-iphone-cover','iphone-covers','pouches-covers'),
 ('magnetic-iphone-cover','iphone-covers','pouches-covers'),
 ('clear-iphone-pouch','iphone-pouches','pouches-covers'),
 ('silicone-iphone-pouch','iphone-pouches','pouches-covers'),
 ('leather-style-pouch','iphone-pouches','pouches-covers'),
 ('iphone-charger','chargers','charging'),
 ('lightning-charging-cable','charging-cables','charging')
) entry(product_slug,child_slug,parent_slug)
join public.categories child on child.slug=entry.child_slug
join public.categories parent on parent.slug=entry.parent_slug
where p.slug=entry.product_slug and p.category_id=parent.category_id;

commit;
