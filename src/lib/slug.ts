/**
 * Product URL slugs — same rules as the backend (src/products/product-slug.ts).
 * Lowercase letters, digits and single hyphens only.
 */

/** Full clean-up: "RIZZ Chelsea-01 Boot – Chocolate" -> "rizz-chelsea-01-boot-chocolate". */
export function slugify(text: string): string {
  return String(text ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "");
}

/**
 * Light clean-up while typing in the slug box: lowercase and hyphens, but a
 * trailing hyphen is kept so the admin can keep typing the next word.
 */
export function slugifyWhileTyping(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "");
}
