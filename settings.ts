import { prisma } from "@/lib/prisma";

export const MAINTENANCE_KEY = "maintenance_mode";

export async function getMaintenanceMode(): Promise<boolean> {
  try {
    const s = await prisma.siteSetting.findUnique({ where: { key: MAINTENANCE_KEY } });
    return s?.value === "true";
  } catch {
    return false;
  }
}

export async function setMaintenanceMode(on: boolean) {
  await prisma.siteSetting.upsert({
    where: { key: MAINTENANCE_KEY },
    create: { key: MAINTENANCE_KEY, value: String(on) },
    update: { value: String(on) },
  });
}
