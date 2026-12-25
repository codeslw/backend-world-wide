-- Optional profile photos: of an account (every role) and of a partner's
-- student, who has no account. Both hold the public URL of the stored image.
ALTER TABLE "users" ADD COLUMN "avatarUrl" TEXT;
ALTER TABLE "partner_students" ADD COLUMN "photoUrl" TEXT;

-- edu-crm shows the photos. Partner accounts and partner students are already
-- queued on every change; admins and clients only on the listed columns.
CREATE OR REPLACE FUNCTION people_outbox_user() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."role" = OLD."role" AND NEW."email" = OLD."email"
     AND NEW."passwordChangedAt" IS NOT DISTINCT FROM OLD."passwordChangedAt"
     AND NEW."avatarUrl" IS NOT DISTINCT FROM OLD."avatarUrl" THEN
    RETURN NULL;
  END IF;
  IF TG_OP <> 'INSERT' THEN
    IF OLD."role" = 'ADMIN' THEN PERFORM crm_outbox_enqueue('admin_account', OLD."id"); END IF;
    IF OLD."role" = 'CLIENT' THEN PERFORM crm_outbox_enqueue('client_applicant', OLD."id"); END IF;
  END IF;
  IF TG_OP <> 'DELETE' AND (TG_OP = 'INSERT' OR NEW."role" <> OLD."role") THEN
    IF NEW."role" = 'ADMIN' THEN PERFORM crm_outbox_enqueue('admin_account', NEW."id"); END IF;
    IF NEW."role" = 'CLIENT' THEN PERFORM crm_outbox_enqueue('client_applicant', NEW."id"); END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
