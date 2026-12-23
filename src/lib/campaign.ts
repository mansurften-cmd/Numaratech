/**
 * Which advert or link brought the visitor, so an enquiry can say so.
 *
 * Campaign tags from the page address (utm_source and the rest), the first
 * page opened and the site that linked here, kept in this tab's session
 * storage and nowhere else: no cookie, gone when the tab closes, and sent only
 * with a form the visitor chooses to send. Loaded only on pages that have a
 * form, and described in the privacy notice.
 */

export const TAGS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'] as const;
type Tags = Partial<Record<(typeof TAGS)[number], string>>;

/* Session storage can be missing, or throw, in a private window. */
const read = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* the page works without it */
  }
};

function capture(): Tags {
  const query = new URLSearchParams(location.search);
  const fresh: Tags = {};
  for (const tag of TAGS) {
    const value = query.get(tag);
    if (value) fresh[tag] = value.slice(0, 200);
  }
  if (read('nt_landing') === null) {
    write('nt_landing', location.href.slice(0, 500));
    write('nt_referrer', document.referrer.slice(0, 500));
  }
  // The latest tagged link in this tab wins; an untagged page keeps it.
  if (Object.keys(fresh).length) {
    write('nt_campaign', JSON.stringify(fresh));
    return fresh;
  }
  try {
    return (JSON.parse(read('nt_campaign') ?? '{}') as Tags) ?? {};
  } catch {
    return {};
  }
}

const tags = capture();

/** Everything a form's hidden fields can carry. */
export const origin: Record<string, string> = {
  ...tags,
  landing_page: read('nt_landing') ?? location.href.slice(0, 500),
  referrer: read('nt_referrer') ?? document.referrer.slice(0, 500),
};

/** "linkedin / jan-einvoicing": the tail of a WhatsApp message, in plain
 *  sight, so the visitor sees everything that is sent. Empty without tags. */
export const reference = [tags.utm_source, tags.utm_campaign].filter(Boolean).join(' / ').slice(0, 80);
