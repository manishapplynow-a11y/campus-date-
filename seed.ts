import "dotenv/config";
import { PrismaClient, type Pool } from "@prisma/client";

const prisma = new PrismaClient();

const TEST_USERS: { name: string; emoji: string; pool: Pool; bio: string }[] = [
  { name: "Aarav", emoji: "😎", pool: "BOY_SEEKING_GIRL", bio: "Chai, cricket and bad puns." },
  { name: "Rohan", emoji: "🎧", pool: "BOY_SEEKING_GIRL", bio: "Music is my love language." },
  { name: "Priya", emoji: "🌸", pool: "GIRL_SEEKING_BOY", bio: "Bookworm with a sweet tooth." },
  { name: "Ananya", emoji: "🦋", pool: "GIRL_SEEKING_BOY", bio: "Dancing in the kitchen." },
  { name: "Meera", emoji: "🌙", pool: "LESBIAN", bio: "Stargazer and coffee addict." },
  { name: "Zara", emoji: "🍓", pool: "LESBIAN", bio: "Here for deep late-night talks." },
  { name: "Kabir", emoji: "🔥", pool: "GAY", bio: "Gym, memes and road trips." },
  { name: "Arjun", emoji: "🐼", pool: "GAY", bio: "Foodie. Will rate your playlist." },
];

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL || "owner@example.com").trim().toLowerCase();

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    create: { email: adminEmail, role: "ADMIN", displayName: "Owner", avatarEmoji: "🛡️", onboardedAt: new Date() },
    update: { role: "ADMIN", status: "ACTIVE" },
  });

  for (const [i, u] of TEST_USERS.entries()) {
    const email = `${u.name.toLowerCase()}@test.local`;
    await prisma.user.upsert({
      where: { email },
      create: {
        email,
        displayName: u.name,
        avatarEmoji: u.emoji,
        bio: u.bio,
        birthYear: 2000 + (i % 5),
        pool: u.pool,
        poolLocked: true,
        poolLockedAt: new Date(),
        onboardedAt: new Date(),
      },
      update: {},
    });
  }

  await prisma.siteSetting.upsert({ where: { key: "maintenance_mode" }, create: { key: "maintenance_mode", value: "false" }, update: {} });

  const line = "═".repeat(58);
  console.log(`\n${line}\n  💖 Campus Date seeded\n${line}`);
  console.log(`  ADMIN login (OTP):  ${admin.email}`);
  console.log(`  → open /login, enter that email, the 6-digit code is shown`);
  console.log(`    on the page (dev mode) and printed in the server terminal.\n`);
  console.log(`  Test users (log in the same way with the OTP):`);
  for (const u of TEST_USERS) console.log(`    ${u.name.toLowerCase()}@test.local   ${u.pool}`);
  console.log(`${line}\n`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
