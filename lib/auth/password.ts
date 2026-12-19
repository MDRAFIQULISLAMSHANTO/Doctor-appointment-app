// Password rule shared by sign-up, reset and change. Long beats complex:
// 8+ characters, not all the same character, not an obvious one.
const COMMON = new Set(["password", "12345678", "123456789", "1234567890", "qwerty123", "11111111", "00000000", "bookmydoc"]);

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters.";
  if (password.length > 72) return "Use 72 characters or fewer.";
  if (/^(.)\1+$/.test(password) || COMMON.has(password.toLowerCase())) return "That password is too easy to guess. Try a short phrase.";
  return null;
}
