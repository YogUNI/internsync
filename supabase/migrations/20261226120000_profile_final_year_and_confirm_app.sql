-- Audit Batch 4 (docs/15 P0-05, P0-06, docs/11 C14):
-- 1. Tambah kolom `final_year` pada `public.profiles` untuk syarat `min_semester = "akhir"`.
-- 2. Perbarui `public.confirm_extraction(...)` agar secara atomik membuat baris
--    `public.applications` berstatus `saved` sehingga lowongan terkonfirmasi
--    langsung muncul di `/papan` dan `/beranda`.

alter table public.profiles
  add column if not exists final_year boolean not null default false;

create or replace function public.confirm_extraction(
  p_user_id uuid,
  p_extraction_id uuid,
  p_result jsonb,
  p_corrections jsonb,
  p_title text,
  p_company text,
  p_job_type text,
  p_deadline date,
  p_source_text text,
  p_doc_kind text,
  p_source_type text,
  p_source_ref text,
  p_text_hash text,
  p_pipeline_version text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_extraction_id uuid;
  v_posting_id uuid;
  v_corr jsonb;
begin
  if p_result is null then
    raise exception 'missing_result' using errcode = '22023';
  end if;

  if p_job_type is not null and p_job_type not in ('mandiri','wajib_kuliah','program_resmi','tidak_jelas') then
    raise exception 'invalid_job_type' using errcode = '22023';
  end if;

  if p_extraction_id is null then
    if p_text_hash is null or p_text_hash = '' or p_pipeline_version is null then
      raise exception 'missing_ticket_data' using errcode = '22023';
    end if;
    insert into public.extractions (
      user_id, doc_kind, source_type, source_ref, text_hash, status,
      pipeline_version, result, cost_usd, latency_ms
    ) values (
      p_user_id,
      coalesce(p_doc_kind, 'lowongan'),
      coalesce(p_source_type, 'text'),
      p_source_ref,
      p_text_hash,
      'confirmed',
      p_pipeline_version,
      p_result,
      0,
      0
    ) returning id into v_extraction_id;
  else
    update public.extractions
       set status = 'confirmed', result = p_result
     where id = p_extraction_id
       and user_id = p_user_id
       and status <> 'confirmed'
    returning id into v_extraction_id;

    if v_extraction_id is null then
      if exists (
        select 1 from public.extractions
         where id = p_extraction_id and user_id = p_user_id and status = 'confirmed'
      ) then
        raise exception 'already_confirmed' using errcode = 'P0001';
      end if;
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;

  for v_corr in
    select value from jsonb_array_elements(coalesce(p_corrections, '[]'::jsonb))
  loop
    insert into public.extraction_corrections (
      extraction_id, user_id, field, old_value, new_value
    ) values (
      v_extraction_id,
      p_user_id,
      v_corr ->> 'field',
      v_corr -> 'old_value',
      v_corr -> 'new_value'
    );
  end loop;

  insert into public.postings (
    user_id, extraction_id, title, company, job_type,
    requirements, deadline, source_text
  ) values (
    p_user_id,
    v_extraction_id,
    coalesce(nullif(p_title, ''), 'Lowongan tanpa judul'),
    p_company,
    coalesce(p_job_type, 'tidak_jelas'),
    p_result,
    p_deadline,
    p_source_text
  ) returning id into v_posting_id;

  -- Langsung buat kartu lamaran berstatus `saved` agar tampil di /papan & /beranda.
  insert into public.applications (
    user_id, posting_id, status, deadline
  ) values (
    p_user_id,
    v_posting_id,
    'saved',
    p_deadline
  ) on conflict (user_id, posting_id) do nothing;

  return v_posting_id;
end;
$$;

revoke all on function public.confirm_extraction(
  uuid, uuid, jsonb, jsonb, text, text, text, date, text, text, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.confirm_extraction(
  uuid, uuid, jsonb, jsonb, text, text, text, date, text, text, text, text, text, text
) to service_role;
