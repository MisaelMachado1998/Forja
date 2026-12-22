-- Isolamento entre grupos e empresas (Row Level Security).
--
-- O app conecta como forja_app, que não é dono das tabelas e por isso só
-- enxerga o que as regras abaixo liberam. Cada transação informa quem é a
-- pessoa em app.user_id (ver src/db/index.ts). Sem isso, nada aparece.
--
-- As funções são SECURITY DEFINER para consultar os acessos sem cair nas
-- próprias regras que elas alimentam.

CREATE SCHEMA app;
--> statement-breakpoint
CREATE FUNCTION app.user_id() RETURNS text
LANGUAGE sql STABLE SET search_path = ''
AS $$ SELECT nullif(current_setting('app.user_id', true), '') $$;
--> statement-breakpoint
CREATE FUNCTION app.is_owner(target_group uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members m
    WHERE m.group_id = target_group AND m.user_id = app.user_id() AND m.role = 'owner'
  )
$$;
--> statement-breakpoint
CREATE FUNCTION app.is_member(target_group uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members m
    WHERE m.group_id = target_group AND m.user_id = app.user_id()
  )
$$;
--> statement-breakpoint
CREATE FUNCTION app.has_company_access(target_company uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.company_access a
    WHERE a.company_id = target_company AND a.user_id = app.user_id()
  )
$$;
--> statement-breakpoint
-- Quem tem o link do convite ainda não é membro, então lê por aqui.
CREATE FUNCTION app.find_invitation(target_hash text)
RETURNS TABLE (email text, role public.member_role, group_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT i.email, i.role, g.name
  FROM public.invitations i JOIN public.groups g ON g.id = i.group_id
  WHERE i.token_hash = target_hash AND i.accepted_at IS NULL AND i.expires_at > now()
$$;
--> statement-breakpoint
-- Única forma de entrar em um grupo. O e-mail da conta precisa ser o convidado.
CREATE FUNCTION app.accept_invitation(target_hash text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  inv public.invitations;
BEGIN
  SELECT i.* INTO inv
  FROM public.invitations i
  JOIN public."user" u ON u.id = app.user_id() AND lower(u.email) = lower(i.email)
  WHERE i.token_hash = target_hash AND i.accepted_at IS NULL AND i.expires_at > now()
  FOR UPDATE OF i;

  IF NOT FOUND OR EXISTS (
    SELECT 1 FROM public.group_members m WHERE m.user_id = app.user_id()
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (inv.group_id, app.user_id(), inv.role);

  IF inv.role <> 'owner' THEN
    INSERT INTO public.company_access (company_id, group_id, user_id)
    SELECT c.id, c.group_id, app.user_id()
    FROM public.companies c
    WHERE c.group_id = inv.group_id AND c.id = ANY (inv.company_ids);
  END IF;

  UPDATE public.invitations SET accepted_at = now() WHERE id = inv.id;
  RETURN true;
END $$;
--> statement-breakpoint
-- Um grupo nunca fica sem dono. O lock evita que dois donos se removam ao
-- mesmo tempo e cada transação ainda enxergue o outro.
CREATE FUNCTION app.keep_one_owner() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM 1 FROM public.groups WHERE id = OLD.group_id FOR UPDATE;
  IF FOUND AND NOT EXISTS (
    SELECT 1 FROM public.group_members WHERE group_id = OLD.group_id AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'last_owner' USING ERRCODE = 'check_violation', CONSTRAINT = 'last_owner';
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER keep_one_owner_on_update AFTER UPDATE OF role ON group_members
FOR EACH ROW WHEN (OLD.role = 'owner' AND NEW.role <> 'owner') EXECUTE FUNCTION app.keep_one_owner();
--> statement-breakpoint
CREATE TRIGGER keep_one_owner_on_delete AFTER DELETE ON group_members
FOR EACH ROW WHEN (OLD.role = 'owner') EXECUTE FUNCTION app.keep_one_owner();
--> statement-breakpoint

ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE company_access ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY groups_read ON groups FOR SELECT TO forja_app
  USING (app.is_member(id));
--> statement-breakpoint
CREATE POLICY members_read ON group_members FOR SELECT TO forja_app
  USING (user_id = app.user_id() OR app.is_owner(group_id));
--> statement-breakpoint
CREATE POLICY members_update ON group_members FOR UPDATE TO forja_app
  USING (app.is_owner(group_id));
--> statement-breakpoint
CREATE POLICY members_delete ON group_members FOR DELETE TO forja_app
  USING (app.is_owner(group_id));
--> statement-breakpoint
CREATE POLICY companies_read ON companies FOR SELECT TO forja_app
  USING (app.is_owner(group_id) OR app.has_company_access(id));
--> statement-breakpoint
CREATE POLICY companies_insert ON companies FOR INSERT TO forja_app
  WITH CHECK (app.is_owner(group_id));
--> statement-breakpoint
CREATE POLICY companies_update ON companies FOR UPDATE TO forja_app
  USING (app.is_owner(group_id));
--> statement-breakpoint
CREATE POLICY access_read ON company_access FOR SELECT TO forja_app
  USING (user_id = app.user_id() OR app.is_owner(group_id));
--> statement-breakpoint
CREATE POLICY access_insert ON company_access FOR INSERT TO forja_app
  WITH CHECK (app.is_owner(group_id));
--> statement-breakpoint
CREATE POLICY access_delete ON company_access FOR DELETE TO forja_app
  USING (app.is_owner(group_id));
--> statement-breakpoint
CREATE POLICY invitations_owner ON invitations FOR ALL TO forja_app
  USING (app.is_owner(group_id)) WITH CHECK (app.is_owner(group_id));
--> statement-breakpoint

-- Permissões mínimas do app. Colunas como group_id não podem ser alteradas.
GRANT USAGE ON SCHEMA public, app TO forja_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "user" TO forja_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON session, account, verification, rate_limit TO forja_app;
--> statement-breakpoint
GRANT SELECT ON groups TO forja_app;
--> statement-breakpoint
GRANT SELECT, DELETE, UPDATE (role) ON group_members TO forja_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (name, segment, color, modules, archived_at, updated_at) ON companies TO forja_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON company_access TO forja_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON invitations TO forja_app;
--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.user_id(), app.is_owner(uuid), app.is_member(uuid),
  app.has_company_access(uuid), app.find_invitation(text), app.accept_invitation(text) TO forja_app;
