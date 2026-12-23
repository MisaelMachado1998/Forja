-- Quem vê o financeiro da empresa vê e atualiza os dados vindos da Gelabox.
-- O app não cria nem apaga linhas: ligar uma empresa é só pelo script
-- gelabox:ligar, senão qualquer dono poderia puxar o financeiro da Gelabox.
ALTER TABLE gelabox_feeds ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY gelabox_feeds_read ON gelabox_feeds FOR SELECT TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('finance'))));
--> statement-breakpoint
CREATE POLICY gelabox_feeds_update ON gelabox_feeds FOR UPDATE TO forja_app
  USING (company_id = ANY (ARRAY(SELECT app.companies_with('finance'))));
--> statement-breakpoint
GRANT SELECT, UPDATE (snapshot, synced_at, attempted_at, failed) ON gelabox_feeds TO forja_app;
