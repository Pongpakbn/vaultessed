-- Category rules matched the bank's whole raw string ("x2 enet desc : จ่ายบิล Shopee note : -"), so a different
-- channel prefix or note suffix missed. Key rules on the merchant part instead. The text is lower-cased and trimmed
-- as before; the bank prefix, "จ่ายบิล" and an empty "note : -" tail are dropped (never down to an empty key).
create or replace function public.category_match_text(p_row jsonb,p_direction text) returns text
language plpgsql immutable set search_path='' as $$
declare raw text; short text;
begin
  raw := lower(btrim(regexp_replace(coalesce(nullif(p_row->'statement_origin'->>'description',''),
    case when p_direction='expense' then p_row->>'merchant_name' else null end,''),'[[:space:]]+',' ','g')));
  short := btrim(regexp_replace(regexp_replace(regexp_replace(raw,'^(x[0-9]+ )?(enet )?desc ?: ?',''),' ?note ?: ?-?$',''),'^จ่ายบิล +',''));
  return coalesce(nullif(short,''),raw);
end;
$$;
revoke all on function public.category_match_text(jsonb,text) from public,anon,authenticated;

-- Existing rules were saved with the long key: shorten them the same way (a rule that would collide with another is dropped).
do $$
begin
  delete from public.category_rules r using public.category_rules o
  where r.id<>o.id and r.user_id=o.user_id and r.direction=o.direction
    and btrim(regexp_replace(regexp_replace(regexp_replace(r.match_text,'^(x[0-9]+ )?(enet )?desc ?: ?',''),' ?note ?: ?-?$',''),'^จ่ายบิล +',''))
      = btrim(regexp_replace(regexp_replace(regexp_replace(o.match_text,'^(x[0-9]+ )?(enet )?desc ?: ?',''),' ?note ?: ?-?$',''),'^จ่ายบิล +',''))
    and r.id>o.id;
  update public.category_rules set match_text=coalesce(nullif(btrim(regexp_replace(regexp_replace(regexp_replace(match_text,'^(x[0-9]+ )?(enet )?desc ?: ?',''),' ?note ?: ?-?$',''),'^จ่ายบิล +','')),''),match_text);
end $$;
