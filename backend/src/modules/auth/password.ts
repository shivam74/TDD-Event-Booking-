import bcrypt from 'bcrypt';

/**
 * Hashes a plaintext password using bcrypt with the configured cost factor.
 */
export async function hashPassword(plainText: string, saltRounds: number): Promise<string> {
  return bcrypt.hash(plainText, saltRounds);
}

/**
 * Verifies a plaintext password against a stored bcrypt hash.
 */
export async function verifyPassword(plainText: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainText, hash);
}
