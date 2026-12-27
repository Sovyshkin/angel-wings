import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()
try {
  const sql = await readFile(new URL('../prisma/sql/angel-wings-ai.sql', import.meta.url), 'utf8')
  const statements = sql.split(';').map(statement => statement.trim()).filter(Boolean)
  await db.$transaction(statements.map(statement => db.$executeRawUnsafe(statement)))
  console.log('Angel Wings AI schema ready')
} finally {
  await db.$disconnect()
}
