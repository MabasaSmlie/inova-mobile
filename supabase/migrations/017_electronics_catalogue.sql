begin;

insert into public.categories(category_name,slug) values
 ('PlayStation','playstation')
on conflict (slug) do nothing;

insert into public.categories(category_name,slug,parent_category_id)
select entry.name,entry.slug,parent.category_id
from (values
 ('PlayStation Consoles','playstation-consoles','playstation'),
 ('PlayStation Controllers and Accessories','playstation-accessories','playstation'),
 ('Chargers and Cables','charging','accessories')
) entry(name,slug,parent_slug)
join public.categories parent on parent.slug=entry.parent_slug
on conflict (slug) do nothing;

commit;
