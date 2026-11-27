import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

// BR 8.1: password di-hash (bcrypt), minimal 8 karakter.
export const MIN_PASSWORD_LENGTH = 8;

// Dipakai saat Ketua bikin pengurus baru tanpa isi password manual, atau reset password
// pengurus yang lupa — bukan tautan reset (tidak ada layanan email di project ini), jadi
// langsung diset ke nilai tetap yang gampang diingat & diberitahukan manual (WhatsApp dst).
// 8 digit (bukan "1234" polos) supaya tetap lolos MIN_PASSWORD_LENGTH di atas.
export const DEFAULT_RESET_PASSWORD = '12345678';

export function validatePasswordStrength(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password minimal ${MIN_PASSWORD_LENGTH} karakter`;
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
