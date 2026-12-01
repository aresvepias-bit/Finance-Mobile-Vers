import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ status: "error", message: "Sesi tidak ditemukan" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { username: session.username } });
    if (!user) {
      return NextResponse.json({ status: "error", message: "User tidak valid" }, { status: 401 });
    }

    return NextResponse.json({
      status: "success",
      username: user.username,
      email: user.email,
      role: user.role,
      mustChangePassword: session.mustChangePassword,
    });
  } catch (error: any) {
    return NextResponse.json(
      { status: "error", message: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}
