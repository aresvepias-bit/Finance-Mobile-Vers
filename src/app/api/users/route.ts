import { NextResponse } from "next/server";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { canManageUsers, isRole, isValidEmail, passwordProblem } from "@/lib/users";

// Kelola user: hanya Superadmin. Semua user memakai data keuangan yang sama.

function fail(message: string, status: number) {
  return NextResponse.json({ status: "error", message }, { status });
}

async function requireSuperadmin(request: Request) {
  const me = await getSessionUser(request);
  return me && canManageUsers(me.role) ? me : null;
}

function toRecord(user: User) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    lockedUntil: user.lockedUntil && user.lockedUntil > new Date() ? user.lockedUntil : null,
    createdAt: user.createdAt,
  };
}

/** Cek username/email belum dipakai user lain. Mengembalikan pesan error atau null. */
async function findConflict(username: string, email: string, exceptId?: string) {
  if (username) {
    const taken = await prisma.user.findUnique({ where: { username } });
    if (taken && taken.id !== exceptId) return "Username sudah dipakai user lain!";
  }
  if (email) {
    const taken = await prisma.user.findUnique({ where: { email } });
    if (taken && taken.id !== exceptId) return "Email sudah dipakai user lain!";
  }
  return null;
}

/** Validasi field yang diisi; field kosong dilewati. */
function validate(username: string, email: string, password: string, role: unknown) {
  if (username && username.includes("@")) return "Username tidak boleh mengandung @ (pakai kolom email).";
  if (email && !isValidEmail(email)) return "Format email tidak valid!";
  if (password) {
    const problem = passwordProblem(password);
    if (problem) return problem;
  }
  if (role !== undefined && role !== "" && !isRole(role)) return "Peran tidak dikenal!";
  return null;
}

export async function GET(request: Request) {
  try {
    if (!(await requireSuperadmin(request))) return fail("Hanya Superadmin yang bisa mengelola user.", 403);
    const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
    return NextResponse.json({ status: "success", data: users.map(toRecord) });
  } catch (error: any) {
    return fail(error.message || "Internal server error", 500);
  }
}

export async function POST(request: Request) {
  try {
    if (!(await requireSuperadmin(request))) return fail("Hanya Superadmin yang bisa mengelola user.", 403);

    const body = await request.json();
    const username = String(body.username || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = body.role || "admin";

    if (!username || !email || !password) return fail("Username, email, dan password wajib diisi!", 400);
    const invalid = validate(username, email, password, role);
    if (invalid) return fail(invalid, 400);
    const conflict = await findConflict(username, email);
    if (conflict) return fail(conflict, 409);

    const user = await prisma.user.create({
      data: { username, email, password: await hashPassword(password), role },
    });
    return NextResponse.json({ status: "success", message: "User berhasil ditambahkan", data: toRecord(user) });
  } catch (error: any) {
    return fail(error.message || "Internal server error", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const me = await requireSuperadmin(request);
    if (!me) return fail("Hanya Superadmin yang bisa mengelola user.", 403);

    const body = await request.json();
    const existing = body.id ? await prisma.user.findUnique({ where: { id: String(body.id) } }) : null;
    if (!existing) return fail("User tidak ditemukan!", 404);

    const username = String(body.username || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || ""); // diisi = reset password
    const role = body.role;
    const isSelf = existing.id === me.id;

    const invalid = validate(username, email, password, role);
    if (invalid) return fail(invalid, 400);
    // Akun sendiri diubah lewat Profil (wajib password saat ini); peran sendiri dikunci supaya selalu ada Superadmin
    if (isSelf && (password || (email && email !== existing.email))) {
      return fail("Ganti email/password akun sendiri lewat Pengaturan → Profil & Keamanan.", 400);
    }
    if (isSelf && role && role !== existing.role) return fail("Tidak bisa mengubah peran akun sendiri.", 400);
    const conflict = await findConflict(username, email, existing.id);
    if (conflict) return fail(conflict, 409);

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        ...(username ? { username } : {}),
        ...(email ? { email } : {}),
        ...(role ? { role } : {}),
        // Reset password atau buka kunci: hitungan salah password ikut di-nol-kan
        ...(password ? { password: await hashPassword(password) } : {}),
        ...(password || body.unlock ? { failedAttempts: 0, lockedUntil: null } : {}),
      },
    });

    const response = NextResponse.json({ status: "success", message: "User berhasil diperbarui", data: toRecord(updated) });
    // Username sendiri berubah: terbitkan token sesi baru (user lain harus login ulang)
    if (isSelf && updated.username !== existing.username) {
      response.cookies.set(SESSION_COOKIE, await createSessionToken(updated.username), sessionCookieOptions);
    }
    return response;
  } catch (error: any) {
    return fail(error.message || "Internal server error", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const me = await requireSuperadmin(request);
    if (!me) return fail("Hanya Superadmin yang bisa mengelola user.", 403);

    const id = new URL(request.url).searchParams.get("id");
    if (!id) return fail("ID user wajib diisi!", 400);
    if (id === me.id) return fail("Tidak bisa menghapus akun sendiri.", 400);

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return fail("User tidak ditemukan!", 404);

    await prisma.user.delete({ where: { id } });
    return NextResponse.json({ status: "success", message: "User berhasil dihapus" });
  } catch (error: any) {
    return fail(error.message || "Internal server error", 500);
  }
}
