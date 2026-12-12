create function public.blog_duplicate_key(value text) returns text language sql immutable strict parallel safe set search_path = pg_catalog as $$ select md5(regexp_replace(lower(normalize(value, NFKC)), '[[:space:]]+', '', 'g')) $$;
create index blog_clinic_title_lookup on public.blog_articles(public.blog_duplicate_key(category),public.blog_duplicate_key(title)) where category ~* '치과|dental';
create index blog_clinic_body_lookup on public.blog_articles(public.blog_duplicate_key(category),public.blog_duplicate_key(content)) where category ~* '치과|dental';
create function public.reject_duplicate_clinic_post() returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare c text := public.blog_duplicate_key(new.category); t text := public.blog_duplicate_key(new.title); b text := public.blog_duplicate_key(new.content); check_title boolean := true; check_body boolean := true;
begin
 if new.category !~* '치과|dental' then return new; end if;
 if tg_op='UPDATE' and c=public.blog_duplicate_key(old.category) then
 check_title := t is distinct from public.blog_duplicate_key(old.title);
 check_body := b is distinct from public.blog_duplicate_key(old.content);
 end if;
 if not(check_title or check_body) then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('clinic-blog:'||c,0));
 if check_title and exists(select 1 from public.blog_articles a where a.category ~* '치과|dental' and public.blog_duplicate_key(a.category)=c and a.id<>new.id and public.blog_duplicate_key(a.title)=t) then raise exception using errcode='23505',message='이 치과에 같은 제목의 글이 이미 게시되어 있습니다.'; end if;
 if check_body and exists(select 1 from public.blog_articles a where a.category ~* '치과|dental' and public.blog_duplicate_key(a.category)=c and a.id<>new.id and public.blog_duplicate_key(a.content)=b) then raise exception using errcode='23505',message='이 치과에 같은 본문의 글이 이미 게시되어 있습니다.'; end if;
 return new;
end $$;
create trigger clinic_article_duplicate_guard before insert or update of category,title,content on public.blog_articles for each row execute function public.reject_duplicate_clinic_post();
