import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const PASSWORD_DEMO = "demo1234";

async function main() {
  const slug = "demo";

  await prisma.tenant.deleteMany({ where: { slug } });

  await prisma.tenant.create({
    data: {
      slug,
      nombre: "Estudio Demo",
      moneda: "ARS",
      tarifaHoraria: 25000,
      minimoEstudio: 15000,
      fijoPreparacion: 5000,
      passwordHash: await bcrypt.hash(PASSWORD_DEMO, 10),
    },
  });

  console.log(`Tenant "${slug}" creado. Contraseña de dev: "${PASSWORD_DEMO}".`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
