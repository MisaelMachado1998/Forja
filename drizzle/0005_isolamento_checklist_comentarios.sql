-- Checklist e comentários dos cards. Quem vê o card vê os dois; quem edita
-- cards mexe no checklist e comenta. Cada pessoa só apaga o próprio comentário.

-- Autor e hora vêm da transação, nunca do que o app mandar.
CREATE FUNCTION app.stamp_comment() RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.author_id := app.user_id();
  NEW.created_at := now();
  RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.stamp_comment() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER stamp_comment BEFORE INSERT ON task_comments
FOR EACH ROW EXECUTE FUNCTION app.stamp_comment();
--> statement-breakpoint

ALTER TABLE task_checklist_items ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE task_comments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY checklist_read ON task_checklist_items FOR SELECT TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('tasks'))));
--> statement-breakpoint
CREATE POLICY checklist_insert ON task_checklist_items FOR INSERT TO forja_app
  WITH CHECK (company_id = ANY (ARRAY(SELECT app.companies_with_task_edit())));
--> statement-breakpoint
CREATE POLICY checklist_update ON task_checklist_items FOR UPDATE TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with_task_edit())));
--> statement-breakpoint
CREATE POLICY checklist_delete ON task_checklist_items FOR DELETE TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with_task_edit())));
--> statement-breakpoint
CREATE POLICY comments_read ON task_comments FOR SELECT TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('tasks'))));
--> statement-breakpoint
CREATE POLICY comments_insert ON task_comments FOR INSERT TO forja_app
  WITH CHECK (company_id = ANY (ARRAY(SELECT app.companies_with_task_edit())));
--> statement-breakpoint
CREATE POLICY comments_delete ON task_comments FOR DELETE TO forja_app
  USING (author_id = app.user_id() AND company_id = ANY (ARRAY(SELECT app.companies_with_task_edit())));
--> statement-breakpoint

GRANT SELECT, INSERT, DELETE, UPDATE (done) ON task_checklist_items TO forja_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON task_comments TO forja_app;
