-- A required document marked as handed in without a file (a paper original,
-- say), and the verdict on it. A file uploaded for the requirement takes over.
CREATE TABLE "application_document_receipts" (
    "id" TEXT NOT NULL,
    "partnerApplicationId" TEXT,
    "applicationId" TEXT,
    "requirementKey" TEXT NOT NULL,
    "status" "ApplicationDocumentStatus" NOT NULL DEFAULT 'IN_REVIEW',
    "reviewNote" TEXT,
    "markedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "application_document_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "application_document_receipts_partnerApplicationId_requirem_key"
    ON "application_document_receipts"("partnerApplicationId", "requirementKey");
CREATE UNIQUE INDEX "application_document_receipts_applicationId_requirementKey_key"
    ON "application_document_receipts"("applicationId", "requirementKey");

ALTER TABLE "application_document_receipts" ADD CONSTRAINT "application_document_receipts_partnerApplicationId_fkey"
    FOREIGN KEY ("partnerApplicationId") REFERENCES "partner_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "application_document_receipts" ADD CONSTRAINT "application_document_receipts_applicationId_fkey"
    FOREIGN KEY ("applicationId") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A mark changes the application's progress, like a file does.
CREATE TRIGGER document_outbox_receipt AFTER INSERT OR UPDATE OR DELETE ON "application_document_receipts"
  FOR EACH ROW EXECUTE FUNCTION document_outbox_application();
