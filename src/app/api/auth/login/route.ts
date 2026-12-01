import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, isHashedPassword, verifyPassword } from "@/lib/password";
import { createSessionToken, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { passwordProblem } from "@/lib/users";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const WRONG = "Email atau password salah!";

function fail(message: string, status: number) {
  return NextResponse.json({ status: "error", message }, { status });
}

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    const identifier = String(email || "").trim();
    const pwd = String(password || "");

    if (!identifier || !pwd) {
      return fail("Email dan password wajib diisi!", 400);
    }
    if (pwd.length > 128) return fail(WRONG, 401);

    // Login pakai email; username lama masih diterima supaya akun yang belum punya email tidak terkunci
    const user = identifier.includes("@")
      ? await prisma.user.findUnique({ where: { email: identifier.toLowerCase() } })
      : await prisma.user.findUnique({ where: { username: identifier } });

    // Email tidak terdaftar tetap menjalankan pengecekan hash, supaya waktu respons tidak membocorkannya
    const valid = await verifyPassword(pwd, user?.password);
    if (!user) return fail(WRONG, 401);

    // Terkunci sementara setelah terlalu banyak salah password
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      return fail(`Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit.`, 429);
    }

    if (!valid) {
      const attempts = user.failedAttempts + 1;
      const locked = attempts >= MAX_ATTEMPTS;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedAttempts: locked ? 0 : attempts,
          lockedUntil: locked ? new Date(Date.now() + LOCK_MINUTES * 60000) : null,
        },
      });
      return locked
        ? fail(`Salah ${MAX_ATTEMPTS}x. Login dikunci ${LOCK_MINUTES} menit.`, 429)
        : fail(`${WRONG} Sisa percobaan: ${MAX_ATTEMPTS - attempts}.`, 401);
    }

    // Berhasil: reset hitungan & upgrade nilai lama (teks biasa) ke hash
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
        ...(isHashedPassword(user.password) ? {} : { password: await hashPassword(pwd) }),
      },
    });

    // Password lama yang tidak memenuhi aturan baru (mis. PIN 6 angka) wajib diganti dulu
    const mustChangePassword = passwordProblem(pwd) !== null;
    const response = NextResponse.json({
      status: "success",
      username: user.username,
      email: user.email,
      role: user.role,
      mustChangePassword,
    });
    response.cookies.set(SESSION_COOKIE, await createSessionToken(user.username, { mustChangePassword }), sessionCookieOptions);
    return response;
  } catch (error: any) {
    return fail(error.message || "Internal server error", 500);
  }
}
