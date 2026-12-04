import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_USER_EMAIL || 'demo@buildcoreoperations.com').trim().toLowerCase();
  const rawPassword = process.env.SEED_USER_PASSWORD || 'CondenserDemo123!';
  const name = process.env.SEED_USER_NAME || 'Demo Manager';
  const company = process.env.SEED_USER_COMPANY || 'Demo Builder';

  const password = await bcrypt.hash(rawPassword, 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      password,
      name,
      company,
      signOff: name.split(/\s+/)[0] || name,
    },
  });
  console.log('Seeded user:', user.id, user.email);

  const count = await prisma.user.count();
  console.log('Total users:', count);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
