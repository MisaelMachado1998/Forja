-- Quem vê o quadro pode mover os cards. O resto do card continua só com quem
-- edita: a regra de linha não distingue colunas, então o gatilho confere.

CREATE FUNCTION app.only_editors_change_task() RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF (NEW.title, NEW.description, NEW.assignee_id, NEW.due_date)
      IS DISTINCT FROM (OLD.title, OLD.description, OLD.assignee_id, OLD.due_date)
    AND NEW.company_id NOT IN (SELECT app.companies_with_task_edit())
  THEN
    RAISE EXCEPTION 'only_move' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.only_editors_change_task() FROM PUBLIC;
--> statement-breakpoint
-- Só vale para o app. Apagar uma conta também altera assignee_id, mas isso é
-- feito pelo próprio banco, como dono da tabela.
CREATE TRIGGER only_editors_change_task BEFORE UPDATE ON tasks
FOR EACH ROW WHEN (current_user = 'forja_app') EXECUTE FUNCTION app.only_editors_change_task();
--> statement-breakpoint
DROP POLICY tasks_update ON tasks;
--> statement-breakpoint
CREATE POLICY tasks_update ON tasks FOR UPDATE TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('tasks'))));
