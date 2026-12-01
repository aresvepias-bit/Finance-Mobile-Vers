import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { isValidEmail, passwordProblem } from "@/lib/users";
import { createSessionToken, getSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

function fail(message: string, status: number) {
  return NextResponse.json({ status: "error", message }, { status });
}

export async function PUT(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) return fail("Sesi tidak ditemukan", 401);

    const { username, email, newPassword, currentPassword } = await request.json();
    const newUsername = String(username || "").trim();
    const newEmail = String(email || "").trim().toLowerCase();
    const nextPassword = String(newPassword || "");
    const current = String(currentPassword || "");

    if (!newUsername && !newEmail && !nextPassword) return fail("Data update tidak boleh kosong!", 400);
    if (newUsername.includes("@")) return fail("Username tidak boleh mengandung @ (pakai kolom email).", 400);
    if (newEmail && !isValidEmail(newEmail)) return fail("Format email tidak valid!", 400);
    if (nextPassword) {
      const problem = passwordProblem(nextPassword);
      if (problem) return fail(problem, 400);
    }

    const user = await prisma.user.findUnique({ where: { username: session.username } });
    if (!user) return fail("User tidak ditemukan", 404);

    // Ganti password atau email login wajib membuktikan password saat ini
    const emailChanged = !!newEmail && newEmail !== user.email;
    if (nextPassword || emailChanged) {
      if (!current) return fail("Masukkan password saat ini untuk mengganti password atau email.", 400);
      if (!(await verifyPassword(current, user.password))) return fail("Password saat ini salah!", 401);
      if (nextPassword && nextPassword === current) return fail("Password baru harus berbeda dari password lama.", 400);
    }

    if (newUsername && newUsername !== user.username) {
      const taken = await prisma.user.findUnique({ where: { username: newUsername } });
      if (taken) return fail("Username sudah dipakai akun lain!", 409);
    }
    if (emailChanged) {
      const taken = await prisma.user.findUnique({ where: { email: newEmail } });
      if (taken && taken.id !== user.id) return fail("Email sudah dipakai akun lain!", 409);
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(newUsername ? { username: newUsername } : {}),
        ...(emailChanged ? { email: newEmail } : {}),
        ...(nextPassword ? { password: await hashPassword(nextPassword) } : {}),
      },
    });

    // Password sudah diganti = tanda "wajib ganti password" dicabut
    const mustChangePassword = session.mustChangePassword && !nextPassword;
    const response = NextResponse.json({
      status: "success",
      message: "Profil berhasil diperbarui",
      username: updatedUser.username,
      email: updatedUser.email,
      mustChangePassword,
    });

    // Username berubah atau tanda password lemah dicabut: terbitkan token sesi baru
    if (updatedUser.username !== session.username || mustChangePassword !== session.mustChangePassword) {
      response.cookies.set(
        SESSION_COOKIE,
        await createSessionToken(updatedUser.username, { mustChangePassword }),
        sessionCookieOptions
      );
    }

    return response;
  } catch (error: any) {
    return fail(error.message || "Internal server error", 500);
  }
}
