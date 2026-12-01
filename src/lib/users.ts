// Peran akun. Data keuangan dipakai bersama semua user; peran hanya membatasi apa yang boleh dilakukan.
// Dipakai di browser maupun server, jadi jangan import modul server di sini.

export const ROLES = ["superadmin", "admin", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_INFO: Record<Role, { label: string; description: string }> = {
  superadmin: { label: "Superadmin", description: "Semua akses + kelola user" },
  admin: { label: "Admin", description: "Catat & ubah data, tanpa kelola user" },
  viewer: { label: "Viewer", description: "Hanya lihat, tidak bisa mengubah data" },
};

export interface UserRecord {
  id: string;
  username: string;
  email: string | null;
  role: Role;
  lockedUntil: string | null;
  createdAt: string;
}

export function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}

export function roleLabel(role?: string | null) {
  return isRole(role) ? ROLE_INFO[role].label : role || "-";
}

/** Boleh menambah / mengubah / menghapus data keuangan. */
export function canWrite(role?: string | null) {
  return role === "superadmin" || role === "admin";
}

export function canManageUsers(role?: string | null) {
  return role === "superadmin";
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
