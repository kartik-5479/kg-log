export function isAllowedUser(email?: string | null): boolean {
  if (!email) return false;
  const raw = process.env.NEXT_PUBLIC_ALLOWED_EMAILS || "";
  const allowedList = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (allowedList.length === 0) return false;
  return allowedList.includes(email.trim().toLowerCase());
}