import "dotenv/config";
import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedDemoContent } from "../src/lib/demo/dataset";

const prisma = new PrismaClient();

const WORKSPACE = {
  slug: "nordwave-studio",
  name: "Nordwave Studio",
  businessName: "Nordwave Studio",
  businessDescription:
    "Nordwave Studio is an independent brand and digital design studio in Berlin. We build brand strategy, visual identities, packaging and websites for small consumer brands, and we run a hands-on design sprint process with clients.",
  industry: "Brand & digital design",
  website: "https://nordwave.studio",
  targetAudience: "Founders and marketing leads at small DTC consumer brands",
  defaultTone: "friendly",
  brandKeywords: ["brand strategy", "visual identity", "web design", "packaging"],
  bannedPhrases: ["cheap", "guaranteed results"],
  timezone: "Europe/Berlin",
};

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL ?? "demo@cadence.app";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "Demo1234!";
  const passwordHash = await bcrypt.hash(password, 10);

  const workspace = await prisma.workspace.upsert({
    where: { slug: WORKSPACE.slug },
    update: {
      name: WORKSPACE.name,
      businessName: WORKSPACE.businessName,
      businessDescription: WORKSPACE.businessDescription,
      industry: WORKSPACE.industry,
      website: WORKSPACE.website,
      targetAudience: WORKSPACE.targetAudience,
      defaultTone: WORKSPACE.defaultTone,
      brandKeywords: WORKSPACE.brandKeywords,
      bannedPhrases: WORKSPACE.bannedPhrases,
      timezone: WORKSPACE.timezone,
    },
    create: WORKSPACE,
  });

  const people: Array<{ email: string; name: string; role: Role; avatarColor: string }> = [
    { email, name: "Ada Rao", role: "ADMIN", avatarColor: "violet" },
    { email: "maya@cadence.app", name: "Maya Okafor", role: "MANAGER", avatarColor: "emerald" },
    { email: "reviewer@cadence.app", name: "Ravi Menon", role: "VIEWER", avatarColor: "amber" },
  ];

  const users: Array<{ id: string; role: Role; name: string }> = [];
  for (const person of people) {
    const existing = await prisma.user.findUnique({ where: { email: person.email } });
    const user = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: {
            workspaceId: workspace.id,
            name: person.name,
            role: person.role,
            avatarColor: person.avatarColor,
          },
        })
      : await prisma.user.create({
          data: {
            workspaceId: workspace.id,
            email: person.email,
            name: person.name,
            role: person.role,
            avatarColor: person.avatarColor,
            passwordHash,
          },
        });
    users.push({ id: user.id, role: user.role, name: user.name });
  }

  await seedDemoContent(prisma, workspace, users);

  console.log("\n✔ Seed complete");
  console.log(`  Workspace : ${workspace.name}`);
  console.log(`  Admin     : ${email} / ${password}`);
  console.log("  Manager   : maya@cadence.app / " + password);
  console.log("  Viewer    : reviewer@cadence.app / " + password);
  console.log("  Posts     :", await prisma.post.count({ where: { workspaceId: workspace.id } }));
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
