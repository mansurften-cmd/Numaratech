/** WhatsApp links with the message already written. No imports, so the page
 *  scripts can use it without pulling in the site's settings. */

/** Spaces as %20, never "+": some phones show the plus signs. */
export const whatsappLink = (base: string, message: string) => `${base}?text=${encodeURIComponent(message)}`;

/** Splits a link back into its base and its message. */
export function readWhatsappLink(href: string): { base: string; message: string } {
  const [base, query = ''] = href.split('?text=');
  return { base, message: decodeURIComponent(query) };
}
