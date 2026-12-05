-- ============================================================
-- 105: ترتيب افتراضي تلقائي لأي إسناد جديد بلا ترتيب
-- ============================================================
-- سبب الملف: إسناد مشاريع دون إعادة ترقيم ترك judging_order فارغًا،
-- فتعطّل جدول «ترتيب التحكيم». الآن: أي صف يُضاف للجنة بلا ترتيب يأخذ
-- ترتيب الفريق نفسه في اللجنة إن وُجد، وإلا (أكبر ترتيب + 1). لا يمسّ أي ترتيب قائم.
create or replace function public.judge_assignment_default_order()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.committee_id is not null and new.judging_order is null then
    select a.judging_order into new.judging_order from public.judge_assignments a
    where a.committee_id = new.committee_id and a.round_id = new.round_id and a.team_id = new.team_id
      and a.judging_order is not null limit 1;
    if new.judging_order is null then
      select coalesce(max(a.judging_order), 0) + 1 into new.judging_order from public.judge_assignments a
      where a.committee_id = new.committee_id and a.round_id = new.round_id;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_judge_assignment_default_order on public.judge_assignments;
create trigger trg_judge_assignment_default_order
before insert or update of committee_id on public.judge_assignments
for each row execute function public.judge_assignment_default_order();
