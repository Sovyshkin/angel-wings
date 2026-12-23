import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

try {
  const columns = await prisma.$queryRawUnsafe("PRAGMA table_info('users')")
  if (!columns.length) throw new Error('Таблица users отсутствует')
  if (!columns.some(column => column.name === 'ageConfirmedAt')) {
    await prisma.$executeRawUnsafe('ALTER TABLE users ADD COLUMN ageConfirmedAt DATETIME')
  }
  console.log('[DB] account age confirmation is ready')
} finally {
  await prisma.$disconnect()
}
