import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { canManageUsers, canWrite } from "@/lib/users";

// Endpoint yang boleh diakses tanpa login
const PUBLIC_API = ["/api/auth/login", "/api/auth/logout", "/api/auth/session"];

function deny(message: string, status: number) {
  return NextResponse.json({ status: "error", message }, { status });
}

/** Semua API data wajib punya sesi yang valid (token bertanda tangan) dan peran yang sesuai. */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_API.includes(pathname)) return NextResponse.next();

  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return deny("Sesi berakhir, silakan login ulang.", 401);
  const { username } = session;

  // Password lemah: hanya boleh akses /api/auth/* (ganti password lewat profil) sampai diganti
  if (session.mustChangePassword && !pathname.startsWith("/api/auth/")) {
    return deny("Ganti password dulu sebelum memakai aplikasi.", 403);
  }

  // Peran dibaca dari database tiap request, supaya user yang dihapus atau diubah perannya langsung berlaku
  let role: string;
  try {
    const user = await prisma.user.findUnique({ where: { username }, select: { role: true } });
    if (!user) return deny("Akun tidak ditemukan, silakan login ulang.", 401);
    role = user.role;
  } catch (error: any) {
    return deny(error.message || "Gagal memeriksa akun.", 500);
  }

  if (pathname.startsWith("/api/users") && !canManageUsers(role)) {
    return deny("Hanya Superadmin yang bisa mengelola user.", 403);
  }
  // Viewer hanya boleh membaca; ubah email/password sendiri (/api/auth/profile) tetap boleh.
  // /api/ai/* memakai POST tapi tidak mengubah data keuangan (hanya bertanya ke AI & menyimpan cache insight).
  if (request.method !== "GET" && !pathname.startsWith("/api/auth/") && !pathname.startsWith("/api/ai/") && !canWrite(role)) {
    return deny("Akun Viewer hanya bisa melihat data, tidak bisa mengubah.", 403);
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
