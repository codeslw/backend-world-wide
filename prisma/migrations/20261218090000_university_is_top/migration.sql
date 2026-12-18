-- A university the admins mark as TOP: it shows a TOP label on the site, can be
-- filtered on, and leads the default order of the list.
ALTER TABLE "universities" ADD COLUMN "isTop" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "universities_isTop_idx" ON "universities"("isTop");
