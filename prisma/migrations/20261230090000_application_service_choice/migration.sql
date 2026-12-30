-- A student applying to a university chooses one of our services for it: "Free
-- Apply", where the admins allow it, or one of the university's tariffs.

-- On by default: until now everyone applied without choosing a paid service.
ALTER TABLE "universities" ADD COLUMN "freeApply" BOOLEAN NOT NULL DEFAULT true;

-- The chosen service with its name and price as they were at that moment.
ALTER TABLE "applications" ADD COLUMN "service" JSONB;

-- Tariffs live in a JSON array and had nothing to refer to them by.
UPDATE "agency_services" s
SET "tariffs" = (
    SELECT COALESCE(jsonb_agg(
        CASE WHEN jsonb_typeof(t.tariff) = 'object' AND COALESCE(t.tariff ->> 'id', '') = ''
             THEN t.tariff || jsonb_build_object('id', gen_random_uuid()::TEXT)
             ELSE t.tariff END
        ORDER BY t.position), '[]'::JSONB)
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s."tariffs") = 'array' THEN s."tariffs" ELSE '[]'::JSONB END)
         WITH ORDINALITY AS t(tariff, position)
)
WHERE jsonb_typeof(s."tariffs") = 'array';

-- A university is published to edu-crm together with its services, so a change
-- of a price list is a change of every university that uses it. (Deleting one
-- updates those universities, which queues them already.)
CREATE OR REPLACE FUNCTION catalog_outbox_capture_agency_service() RETURNS trigger AS $$
BEGIN
    INSERT INTO "catalog_outbox" ("entity", "entityId")
    SELECT 'university', u."id" FROM "universities" u WHERE u."agencyServiceId" = NEW."id";
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER catalog_outbox_agency_service AFTER UPDATE ON "agency_services"
    FOR EACH ROW EXECUTE FUNCTION catalog_outbox_capture_agency_service();

-- edu-crm hasn't seen the flag or the services yet.
INSERT INTO "catalog_outbox" ("entity", "entityId") SELECT 'university', "id" FROM "universities";
