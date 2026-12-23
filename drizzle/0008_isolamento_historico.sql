-- Histórico de movimentações. Quem vê o card vê o histórico. O app só lê: quem
-- grava é o gatilho abaixo, então ninguém inventa, muda ou apaga um registro.

CREATE FUNCTION app.log_task_move() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.task_moves (company_id, task_id, moved_by, from_status, to_status)
  VALUES (NEW.company_id, NEW.id, app.user_id(), OLD.status, NEW.status);
  RETURN NULL;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.log_task_move() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER log_task_move AFTER UPDATE ON tasks
FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION app.log_task_move();
--> statement-breakpoint
ALTER TABLE task_moves ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY task_moves_read ON task_moves FOR SELECT TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('tasks'))));
--> statement-breakpoint
GRANT SELECT ON task_moves TO forja_app;
