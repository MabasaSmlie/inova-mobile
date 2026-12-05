begin;

alter table public.product_images
 add column content_sha256 text unique
 check (content_sha256 ~ '^[a-f0-9]{64}$');

notify pgrst,'reload schema';
commit;
