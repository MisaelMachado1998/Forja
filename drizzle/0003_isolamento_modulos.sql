-- Isolamento do financeiro e das tarefas. Aqui o papel também conta: quem é
-- do financeiro não lê tarefas, e funcionário não lê o financeiro.

-- Empresas em que a pessoa pode usar o módulo. O dono vê todas; os outros,
-- só as liberadas, e só o módulo do próprio papel.
CREATE FUNCTION app.companies_with(target_module public.company_module) RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.id
  FROM public.companies c
  JOIN public.group_members m ON m.group_id = c.group_id AND m.user_id = app.user_id()
  WHERE target_module = ANY (c.modules) AND c.archived_at IS NULL
    AND (
      m.role = 'owner'
      OR (
        ((target_module = 'finance' AND m.role = 'finance') OR (target_module = 'tasks' AND m.role = 'employee'))
        AND EXISTS (
          SELECT 1 FROM public.company_access a WHERE a.company_id = c.id AND a.user_id = m.user_id
        )
      )
    )
$$;
--> statement-breakpoint
-- Hoje só o dono cria e move cards. Para liberar aos funcionários, basta
-- devolver app.companies_with('tasks') e mudar "tasks:edit" em permissions.ts.
CREATE FUNCTION app.companies_with_task_edit() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.id
  FROM public.companies c
  JOIN public.group_members m ON m.group_id = c.group_id AND m.user_id = app.user_id()
  WHERE m.role = 'owner' AND 'tasks' = ANY (c.modules) AND c.archived_at IS NULL
$$;
--> statement-breakpoint
-- Quem criou e quem alterou vêm da transação, nunca do que o app mandar.
CREATE FUNCTION app.stamp_author() RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := app.user_id();
  END IF;
  NEW.updated_by := app.user_id();
  NEW.updated_at := now();
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER stamp_author BEFORE INSERT OR UPDATE OF description, category, amount_cents, due_date, paid_on, kind
ON finance_entries FOR EACH ROW EXECUTE FUNCTION app.stamp_author();
--> statement-breakpoint
CREATE TRIGGER stamp_author BEFORE INSERT OR UPDATE OF title, description, status, assignee_id, due_date
ON tasks FOR EACH ROW EXECUTE FUNCTION app.stamp_author();
--> statement-breakpoint

ALTER TABLE finance_settings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE finance_entries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- ARRAY(SELECT ...) faz o Postgres calcular os acessos uma vez por consulta, não por linha.
CREATE POLICY finance_settings_all ON finance_settings FOR ALL TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('finance'))));
--> statement-breakpoint
CREATE POLICY finance_entries_all ON finance_entries FOR ALL TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('finance'))));
--> statement-breakpoint
CREATE POLICY tasks_read ON tasks FOR SELECT TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('tasks'))));
--> statement-breakpoint
CREATE POLICY tasks_insert ON tasks FOR INSERT TO forja_app
  WITH CHECK (company_id = ANY (ARRAY(SELECT app.companies_with_task_edit())));
--> statement-breakpoint
CREATE POLICY tasks_update ON tasks FOR UPDATE TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with_task_edit())));
--> statement-breakpoint
CREATE POLICY tasks_delete ON tasks FOR DELETE TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with_task_edit())));
--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE (opening_balance_cents) ON finance_settings TO forja_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (kind, description, category, amount_cents, due_date, paid_on, updated_at)
  ON finance_entries TO forja_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (title, description, status, assignee_id, due_date, updated_at)
  ON tasks TO forja_app;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.companies_with(public.company_module), app.companies_with_task_edit(), app.stamp_author() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.companies_with(public.company_module), app.companies_with_task_edit() TO forja_app;
