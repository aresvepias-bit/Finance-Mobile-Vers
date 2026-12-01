import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// Password disimpan sebagai "scrypt$<salt hex>$<hash hex>" (kolom database masih bernama "pin").
// Nilai lama berupa teks biasa masih bisa dipakai login sekali, lalu otomatis di-upgrade ke hash.

const scrypt = promisify(scryptCb) as (pwd: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const PREFIX = "scrypt$";

// Hash palsu untuk email yang tidak terdaftar, supaya waktu respons sama dan email tidak bisa ditebak
const DUMMY_HASH = `${PREFIX}${"00".repeat(16)}$${"00".repeat(32)}`;

export function isHashedPassword(stored: string) {
  return stored.startsWith(PREFIX);
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 32);
  return `${PREFIX}${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined) {
  if (!stored) {
    await verifyPassword(password, DUMMY_HASH);
    return false;
  }
  if (!isHashedPassword(stored)) {
    const a = Buffer.from(password);
    const b = Buffer.from(stored);
    return a.length === b.length && timingSafeEqual(a, b);
  }
  const [, saltHex, hashHex] = stored.split("$");
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}
