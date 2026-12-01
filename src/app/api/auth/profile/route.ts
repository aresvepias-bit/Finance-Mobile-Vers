import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPin } from "@/lib/pin";
import { isValidEmail } from "@/lib/users";
import { createSessionToken, getSessionUsername, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";

export async function PUT(request: Request) {
  try {
    const sessionUser = await getSessionUsername(request);
    if (!sessionUser) {
      return NextResponse.json({ status: "error", message: "Sesi tidak ditemukan" }, { status: 401 });
    }

    const { username, email, pin } = await request.json();
    const newUsername = String(username || "").trim();
    const newEmail = String(email || "").trim().toLowerCase();
    const newPin = String(pin || "");

    if (!newUsername && !newEmail && !newPin) {
      return NextResponse.json({ status: "error", message: "Data update tidak boleh kosong!" }, { status: 400 });
    }
    if (newUsername.includes("@")) {
      return NextResponse.json({ status: "error", message: "Username tidak boleh mengandung @ (pakai kolom email)." }, { status: 400 });
    }
    if (newEmail && !isValidEmail(newEmail)) {
      return NextResponse.json({ status: "error", message: "Format email tidak valid!" }, { status: 400 });
    }
    if (newPin && !/^\d{6}$/.test(newPin)) {
      return NextResponse.json({ status: "error", message: "PIN harus 6 digit angka!" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { username: sessionUser } });
    if (!user) {
      return NextResponse.json({ status: "error", message: "User tidak ditemukan" }, { status: 404 });
    }

    if (newEmail) {
      const taken = await prisma.user.findUnique({ where: { email: newEmail } });
      if (taken && taken.id !== user.id) {
        return NextResponse.json({ status: "error", message: "Email sudah dipakai akun lain!" }, { status: 409 });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(newUsername ? { username: newUsername } : {}),
        ...(newEmail ? { email: newEmail } : {}),
        ...(newPin ? { pin: await hashPin(newPin) } : {}),
      },
    });

    const response = NextResponse.json({
      status: "success",
      message: "Profil berhasil diperbarui",
      username: updatedUser.username,
      email: updatedUser.email,
    });

    // Username berubah: terbitkan token sesi baru
    if (updatedUser.username !== sessionUser) {
      response.cookies.set(SESSION_COOKIE, await createSessionToken(updatedUser.username), sessionCookieOptions);
    }

    return response;
  } catch (error: any) {
    return NextResponse.json(
      { status: "error", message: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}
