import { prisma } from "./db";
import { getSessionUsername } from "./session";

/** User yang sedang login (dari cookie sesi), atau null bila sesi tidak valid / user sudah dihapus. */
export async function getSessionUser(request: Request) {
  const username = await getSessionUsername(request);
  if (!username) return null;
  return prisma.user.findUnique({ where: { username } });
}
