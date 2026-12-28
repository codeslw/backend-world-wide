-- One row for every question to the website's AI assistant, for the statistics
-- and logs in the admin panel.
CREATE TABLE "assistant_questions" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "text" TEXT,
    "turn" INTEGER NOT NULL,
    "language" TEXT NOT NULL,
    "page" TEXT,
    "signedIn" BOOLEAN NOT NULL DEFAULT false,
    "outcome" TEXT NOT NULL,
    "detail" TEXT,
    "model" TEXT,
    "rounds" INTEGER NOT NULL DEFAULT 0,
    "tools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "toolErrors" INTEGER NOT NULL DEFAULT 0,
    "cards" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "offeredCall" BOOLEAN NOT NULL DEFAULT false,
    "firstWordMs" INTEGER,
    "totalMs" INTEGER NOT NULL,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheReadTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheWriteTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "assistant_questions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "assistant_questions_createdAt_idx" ON "assistant_questions"("createdAt");
CREATE INDEX "assistant_questions_conversationId_idx" ON "assistant_questions"("conversationId");
