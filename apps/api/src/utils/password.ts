import bcrypt from "bcrypt";

//number of rounds for the hasing
const salt_ronds = 16;

// Store algorithm, salt, and derived key together so hashes can be verified later.
//function to create a hash
export async function hashPassword(password: string) {
  return await bcrypt.hash(password, salt_ronds);
}

//function to verify a hash
export async function verifyPassword(password: string, encodedHash: string) {
  return await bcrypt.compare(password, encodedHash);
}
