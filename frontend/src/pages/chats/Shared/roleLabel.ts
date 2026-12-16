/** "Teacher", "Parent", "Admin"… from a chat user's role (emails are never shown in chat). */
export function roleLabel(u: unknown): string {
  const role = (u as { role?: { name?: string } | string } | null)?.role;
  const name = typeof role === "object" && role ? role.name : "";
  if (!name) return "";
  return String(name)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
