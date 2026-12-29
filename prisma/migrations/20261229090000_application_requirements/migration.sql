-- What the CRM team asks of an applicant: questions, files or a thing to do.
CREATE TYPE "ApplicationRequirementStatus" AS ENUM ('OPEN', 'SUBMITTED', 'RETURNED', 'APPROVED');

CREATE TABLE "application_requirements" (
    "id" TEXT NOT NULL,
    "partnerApplicationId" TEXT,
    "applicationId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "fields" JSONB NOT NULL DEFAULT '[]',
    "fileSlots" JSONB NOT NULL DEFAULT '[]',
    "status" "ApplicationRequirementStatus" NOT NULL DEFAULT 'OPEN',
    "answers" JSONB NOT NULL DEFAULT '{}',
    "submittedAt" TIMESTAMP(3),
    "submittedByName" TEXT,
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewedByName" TEXT,
    "createdByName" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "application_requirements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "application_requirements_one_owner"
        CHECK (("partnerApplicationId" IS NULL) <> ("applicationId" IS NULL))
);

CREATE TABLE "application_requirement_files" (
    "id" TEXT NOT NULL,
    "requirementId" TEXT NOT NULL,
    "slotId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "application_requirement_files_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "application_requirements_partnerApplicationId_idx" ON "application_requirements"("partnerApplicationId");
CREATE INDEX "application_requirements_applicationId_idx" ON "application_requirements"("applicationId");
CREATE INDEX "application_requirement_files_requirementId_idx" ON "application_requirement_files"("requirementId");
CREATE INDEX "application_requirement_files_fileUrl_idx" ON "application_requirement_files"("fileUrl");

ALTER TABLE "application_requirements" ADD CONSTRAINT "application_requirements_partnerApplicationId_fkey"
    FOREIGN KEY ("partnerApplicationId") REFERENCES "partner_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_requirements" ADD CONSTRAINT "application_requirements_applicationId_fkey"
    FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_requirement_files" ADD CONSTRAINT "application_requirement_files_requirementId_fkey"
    FOREIGN KEY ("requirementId") REFERENCES "application_requirements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Its counts are part of the application's event, like the documents' are.
CREATE TRIGGER document_outbox_requirement AFTER INSERT OR UPDATE OR DELETE ON "application_requirements"
  FOR EACH ROW EXECUTE FUNCTION document_outbox_application();
