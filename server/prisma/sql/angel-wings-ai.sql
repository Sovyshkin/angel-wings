-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_conversations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_messages" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "conversationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETE',
    "sources" TEXT NOT NULL DEFAULT '[]',
    "provider" TEXT,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costMicros" INTEGER,
    "durationMs" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ai_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ai_conversations" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productId" INTEGER NOT NULL,
    "productTitle" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "latestVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_versions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "filename" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "file" BLOB NOT NULL,
    "extracted" TEXT,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "uploadedBy" INTEGER NOT NULL,
    "publishedBy" INTEGER,
    "publishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ai_versions_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "ai_documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_chunks" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "versionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "embedding" TEXT NOT NULL,
    "embeddingModel" TEXT NOT NULL,
    CONSTRAINT "ai_chunks_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ai_versions" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_settings" (
    "userId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "provider" TEXT NOT NULL DEFAULT 'openai',
    "model" TEXT NOT NULL DEFAULT 'gpt-5.4-mini',
    "prompt" TEXT NOT NULL DEFAULT '',
    "audience" TEXT NOT NULL DEFAULT 'customer'
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_usage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" INTEGER NOT NULL,
    "operation" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RESERVED',
    "costMicros" INTEGER NOT NULL,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "durationMs" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_conversations_ownerId_updatedAt_idx" ON "ai_conversations"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_messages_conversationId_id_idx" ON "ai_messages"("conversationId", "id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_documents_productId_idx" ON "ai_documents"("productId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_versions_status_publishedAt_idx" ON "ai_versions"("status", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_versions_documentId_number_key" ON "ai_versions"("documentId", "number");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_chunks_embeddingModel_versionId_idx" ON "ai_chunks"("embeddingModel", "versionId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_chunks_versionId_position_key" ON "ai_chunks"("versionId", "position");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_usage_createdAt_idx" ON "ai_usage"("createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ai_usage_ownerId_createdAt_idx" ON "ai_usage"("ownerId", "createdAt");

