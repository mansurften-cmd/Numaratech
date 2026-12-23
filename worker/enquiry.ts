/**
 * POST /api/enquiry — the site's own form endpoint.
 *
 * Three forms post here: the contact page, the e-invoicing checklist and the
 * call request. Each becomes one plain-text email, handed to Cloudflare's mail
 * binding, which wrangler.toml locks to a single address. Nothing is stored,
 * and no company other than the host is involved.
 *
 * What this file promises, and scripts/test/enquiry.test.mjs checks:
 *   - A visitor is told "sent" only after the mail service has accepted the
 *     message. Every other outcome says it did not send and offers WhatsApp.
 *   - Nothing a visitor types is ever written to a log.
 *   - It works without JavaScript: a plain form post is answered with a
 *     redirect, a scripted one (Accept: application/json) with JSON.
 *
 * There are no Cloudflare imports here, so the tests run it in plain Node.
 */

/* ---------- what it needs from Cloudflare ---------- */

export interface Mail {
  from: { email: string; name: string };
  to: string;
  replyTo?: { email: string; name: string };
  subject: string;
  text: string;
  html: string;
}
interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
/** Bindings from wrangler.toml, typed by hand: four small shapes do not
 *  justify another dependency. The limits are optional so that a missing
 *  binding can never cost an enquiry. */
export interface EnquiryEnv {
  ENQUIRY_MAIL: { send(message: Mail): Promise<{ messageId?: string }> };
  ENQUIRY_TO: string;
  PER_VISITOR?: RateLimit;
  OVERALL?: RateLimit;
}

/* ---------- the forms ---------- */

export type FormKind = 'enquiry' | 'checklist' | 'call';

type FormRule = {
  /** How the email names the form. */
  label: string;
  /** Fields that must be filled in. */
  required: string[];
  /** Where a visitor without JavaScript lands once it is sent. */
  sent: string;
};

export const FORMS: Record<FormKind, FormRule> = {
  enquiry: { label: 'contact form', required: ['name', 'email', 'message'], sent: '/contact/sent/' },
  checklist: {
    label: 'e-invoicing checklist form',
    required: ['name', 'email'],
    sent: '/insights/uae-e-invoicing-readiness-checklist/',
  },
  call: { label: 'call request form', required: ['name', 'phone'], sent: '/contact/sent/' },
};

export const NOT_SENT = '/contact/not-sent/';

/** Every field the endpoint reads, with the most characters it keeps.
 *  Anything else in the post is ignored. */
const LIMITS: Record<string, number> = {
  name: 120,
  company: 160,
  email: 254,
  phone: 40,
  message: 5000,
  vat_trn: 10,
  call_day: 40,
  call_slot: 60,
  topic: 400,
  check: 1500,
  services: 600,
  landing_page: 500,
  referrer: 500,
  utm_source: 200,
  utm_medium: 200,
  utm_campaign: 200,
  utm_term: 200,
  utm_content: 200,
  gclid: 200,
};
/** Only these keep their line breaks. */
const MULTILINE = new Set(['message', 'check', 'services', 'topic']);
/** Ticked only by something that fills in every box it finds. */
export const TRAP = 'botcheck';

const MAX_BODY = 64 * 1024;

/* ---------- reading ---------- */

/** Control characters out (a line break in a name would otherwise be a way to
 *  forge an email header), direction overrides out, white space tidied. */
export function clean(raw: string, max: number, multiline = false): string {
  let text = raw.normalize('NFC').replace(/[\u202A-\u202E\u2066-\u2069]/g, '');
  if (multiline) {
    text = text
      .replace(/\r\n?|[\u2028\u2029]/g, '\n')
      .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, '')
      .replace(/[^\S\n]+$/gm, '')
      .replace(/\n{4,}/g, '\n\n\n');
  } else {
    text = text.replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ');
  }
  // Counted in characters, not UTF-16 units, so a cut never splits one.
  return [...text.trim()].slice(0, max).join('').trim();
}

/** The body as text, or null once it passes the limit. The declared length is
 *  a hint only: the stream itself is counted. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? '0') > MAX_BODY) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export type Submission = { kind: FormKind; trapped: boolean; fields: Record<string, string> };

/** The posted form, cleaned. Null when it is not one of ours. */
export function parse(body: string): Submission | null {
  const params = new URLSearchParams(body);
  const kind = params.get('form') as FormKind | null;
  if (!kind || !Object.hasOwn(FORMS, kind)) return null;
  const fields: Record<string, string> = {};
  for (const [key, max] of Object.entries(LIMITS)) {
    // A set of ticked boxes shares one name; keep them all, one to a line.
    const value = clean(params.getAll(key).join('\n'), max, MULTILINE.has(key));
    if (value) fields[key] = value;
  }
  return { kind, trapped: params.has(TRAP), fields };
}

/* ---------- checking ---------- */

const EMAIL = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\].]{2,}$/;

/** Arabic-Indic and Persian digits, as an Arabic keyboard types them. */
const latinDigits = (text: string) =>
  text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf));

/** The number in international form, digits only, or null when it cannot be
 *  read safely. Handles the ways a UAE mobile gets typed: +971 50…, 00971 50…,
 *  050…, 50…, and the common slip of keeping the zero, +971 050…. */
export function internationalNumber(raw: string): string | null {
  const typed = latinDigits(raw).replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  let digits: string;
  if (typed.startsWith('+')) digits = typed.slice(1);
  else if (typed.startsWith('00')) digits = typed.slice(2);
  else if (/^05\d{8}$/.test(typed)) digits = `971${typed.slice(1)}`;
  else if (/^5\d{8}$/.test(typed)) digits = `971${typed}`;
  else if (/^9710?5\d{8}$/.test(typed)) digits = typed;
  else return null;
  digits = digits.replace(/\D/g, '').replace(/^9710(?=5\d{8}$)/, '971');
  return /^\d{8,15}$/.test(digits) ? digits : null;
}

/** The names of the fields that are missing or cannot be right. */
export function problems({ kind, fields }: Submission): string[] {
  const bad = FORMS[kind].required.filter((key) => !fields[key]);
  if (fields.email && !EMAIL.test(fields.email)) bad.push('email');
  if (fields.phone && latinDigits(fields.phone).replace(/\D/g, '').length < 7) bad.push('phone');
  return [...new Set(bad)];
}

/* ---------- the email ---------- */

/** Must be on the domain that Cloudflare Email Routing runs on, and match
 *  allowed_sender_addresses in wrangler.toml. */
const SENDER = { email: 'website@numaratech.me', name: 'NUMARATECH website' };

const inDubai = (when: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', ...options }).format(when);

/** "2027-01-05" from a date picker reads "Tuesday 5 January 2027". */
function readableDay(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const day = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(day.getTime())) return value;
  return inDubai(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '');
}

/** One part of the email. The text and HTML versions are both drawn from the
 *  same list, so they cannot say different things. */
type Section = { title?: string; rows?: { label: string; value: string; href?: string }[]; body?: string };

export function compose(
  { kind, fields: f }: Submission,
  context: { to: string; page: string; host: string; now: Date }
): Mail {
  const who = f.company ? `${f.name}, ${f.company}` : f.name;
  const when = [f.call_day && readableDay(f.call_day), f.call_slot].filter(Boolean).join(', ');
  const subject = {
    enquiry: `Website enquiry: ${who}`,
    checklist: `Checklist request: ${who}`,
    call: `Call request: ${who}${when ? ` (${when})` : ''}`,
  }[kind];

  const dial = f.phone ? internationalNumber(f.phone) : null;
  const row = (label: string, value?: string, href?: string) => (value ? [{ label, value, href }] : []);
  const body = (title: string, value?: string) => (value ? [{ title, body: value }] : []);

  // No outside links in here, not even wa.me: mail services mark down a new
  // sender for them, and an enquiry in the junk folder is an enquiry lost.
  const sections: Section[] = [
    {
      rows: [
        ...row('Wants a call', when),
        ...row('Phone', f.phone, dial ? `tel:+${dial}` : undefined),
        ...row('Email', f.email, f.email ? `mailto:${f.email}` : undefined),
        ...row('Registered for VAT', f.vat_trn),
      ],
    },
    ...body('Message', f.message),
    ...body('About', f.topic),
    ...body('Services ticked', f.services),
    ...body('E-invoicing check', f.check),
    {
      title: 'Where they came from',
      rows: [
        ...row('Page', context.page),
        ...row('First page', f.landing_page),
        ...row('Came from', f.referrer),
        ...row(
          'Campaign',
          [f.utm_source, f.utm_medium, f.utm_campaign, f.utm_term, f.utm_content].filter(Boolean).join(' / ')
        ),
        ...row('Google ad click', f.gclid),
      ],
    },
  ].filter((section: Section) => section.body || section.rows?.length);

  const sentAt = inDubai(context.now, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const foot = [
    `Sent from the ${FORMS[kind].label} on ${context.host}, ${sentAt}, Dubai time.`,
    ...(f.email ? [`Reply to this email and your answer goes to ${f.email}.`] : []),
  ];

  return {
    from: SENDER,
    to: context.to,
    ...(f.email ? { replyTo: { email: f.email, name: f.name.replace(/["<>\\]/g, '') || f.email } } : {}),
    subject: clean(subject, 180),
    text: asText(who, sections, foot),
    html: asHtml(who, sections, foot),
  };
}

function asText(heading: string, sections: Section[], foot: string[]): string {
  const parts = sections.map(({ title, rows, body }) =>
    [title?.toUpperCase(), ...(rows ?? []).map((r) => `${r.label}: ${r.value}`), body].filter(Boolean).join('\n')
  );
  return [heading, ...parts, foot.join('\n')].join('\n\n');
}

/** Everything a visitor typed is escaped before it goes into the HTML. */
export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Plain, brand-coloured HTML: inline styles only, because mail apps ignore
 *  the rest. */
function asHtml(heading: string, sections: Section[], foot: string[]): string {
  const cell = 'padding:8px 0;border-bottom:1px solid #E4E9EF;vertical-align:top;';
  const parts = sections.map(({ title, rows, body }) => {
    const head = title
      ? `<h2 style="margin:28px 0 8px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#0E7490">${escapeHtml(title)}</h2>`
      : '';
    const list = (rows ?? [])
      .map(({ label, value, href }) => {
        const shown = escapeHtml(value);
        const linked = href ? `<a href="${escapeHtml(href)}" style="color:#0E7490">${shown}</a>` : shown;
        return `<tr><td style="${cell}padding-right:16px;color:#666666;white-space:nowrap">${escapeHtml(label)}</td><td style="${cell}word-break:break-word">${linked}</td></tr>`;
      })
      .join('');
    const table = list ? `<table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border-top:1px solid #0B2F5A">${list}</table>` : '';
    const text = body ? `<p style="margin:0">${escapeHtml(body).replace(/\n/g, '<br>')}</p>` : '';
    return head + table + text;
  });
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"></head>' +
    '<body style="margin:0;padding:24px 16px;background:#ffffff;color:#3A3A3A;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5">' +
    `<div style="max-width:560px"><h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0B2F5A">${escapeHtml(heading)}</h1>` +
    parts.join('') +
    `<p style="margin:28px 0 0;font-size:13px;color:#666666">${foot.map(escapeHtml).join('<br>')}</p>` +
    '</div></body></html>'
  );
}

/* ---------- answering ---------- */

/** public/_headers does not reach responses a Worker writes, so these repeat
 *  what matters from it. */
const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Robots-Tag': 'noindex',
};

export type Outcome =
  | 'sent'
  | 'method'
  | 'origin'
  | 'type'
  | 'size'
  | 'form'
  | 'trap'
  | 'fields'
  | 'limit'
  | 'delivery';

const STATUS: Record<Outcome, number> = {
  sent: 200,
  method: 405,
  origin: 403,
  type: 415,
  size: 413,
  form: 400,
  trap: 422,
  fields: 422,
  limit: 429,
  delivery: 502,
};

function answer(request: Request, outcome: Outcome, kind?: FormKind, fields: string[] = []): Response {
  const extra: Record<string, string> = {};
  if (outcome === 'method') extra.Allow = 'POST';
  if (outcome === 'limit') extra['Retry-After'] = '60';

  const scripted = (request.headers.get('accept') ?? '').includes('application/json');
  // A plain form post gets a page. Opening the address by hand, or posting
  // something that is not a form, gets the bare status.
  if (!scripted && outcome !== 'method' && outcome !== 'type') {
    const to = outcome === 'sent' && kind ? FORMS[kind].sent : NOT_SENT;
    return new Response(null, { status: 303, headers: { ...HEADERS, ...extra, Location: to } });
  }
  const body = outcome === 'sent' ? { ok: true } : { ok: false, error: outcome, ...(fields.length ? { fields } : {}) };
  return new Response(JSON.stringify(body), {
    status: STATUS[outcome],
    headers: { ...HEADERS, ...extra, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

/** The page the form was on, when it was a page of this site. */
function pageOf(request: Request, origin: string): string {
  const referer = request.headers.get('referer') ?? '';
  return referer.startsWith(`${origin}/`) ? clean(referer, 500) : '';
}

/** Same site only. Browsers send Origin with every POST; the Referer covers
 *  the rare one that leaves it out. */
function sameOrigin(request: Request, origin: string): boolean {
  const sent = request.headers.get('origin');
  return sent ? sent === origin : (request.headers.get('referer') ?? '').startsWith(`${origin}/`);
}

export async function handleEnquiry(request: Request, env: EnquiryEnv, now = new Date()): Promise<Response> {
  const { origin, host } = new URL(request.url);

  if (request.method !== 'POST') return answer(request, 'method');
  if (!sameOrigin(request, origin)) return answer(request, 'origin');
  const type = (request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (type !== 'application/x-www-form-urlencoded') return answer(request, 'type');

  const body = await readBody(request);
  if (body === null) return answer(request, 'size');
  const submission = parse(body);
  if (!submission) return answer(request, 'form');
  const { kind } = submission;

  // Never a false "sent": if a person somehow ticked the trap, they are told
  // it did not go and are shown WhatsApp.
  if (submission.trapped) return done('trap');
  const bad = problems(submission);
  if (bad.length) return done('fields', bad);

  if (await overLimit(env, request)) return done('limit');

  const mail = compose(submission, { to: env.ENQUIRY_TO, page: pageOf(request, origin), host, now });
  return done((await deliver(env, mail)) ? 'sent' : 'delivery');

  /** Logs the form and the outcome: never a name, an address or a message. */
  function done(outcome: Outcome, fields: string[] = []): Response {
    console.log(JSON.stringify({ event: 'enquiry', form: kind, outcome, ...(fields.length ? { fields } : {}) }));
    return answer(request, outcome, kind, fields);
  }
}

/** True when this visitor, or everyone together, is sending too fast. A limiter
 *  that fails lets the enquiry through: losing one is worse than one extra. */
async function overLimit(env: EnquiryEnv, request: Request): Promise<boolean> {
  try {
    const visitor = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (env.PER_VISITOR && !(await env.PER_VISITOR.limit({ key: visitor })).success) return true;
    if (env.OVERALL && !(await env.OVERALL.limit({ key: 'all' })).success) return true;
  } catch (error) {
    logFailure('limiter', error);
  }
  return false;
}

/** Sends it. An address the mail service will not take as a reply-to must not
 *  lose the enquiry, so a refusal is tried once more without it: the address
 *  is in the text either way. */
async function deliver(env: EnquiryEnv, mail: Mail): Promise<boolean> {
  try {
    await env.ENQUIRY_MAIL.send(mail);
    return true;
  } catch (error) {
    logFailure('send', error);
  }
  if (!mail.replyTo) return false;
  try {
    const { replyTo: _dropped, ...rest } = mail;
    await env.ENQUIRY_MAIL.send(rest);
    return true;
  } catch (error) {
    logFailure('send without reply-to', error);
    return false;
  }
}

/** The error's code or type only. Its message could repeat what was typed. */
function logFailure(step: string, error: unknown): void {
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
  console.error(JSON.stringify({ event: 'enquiry-error', step, code: String(code ?? name ?? 'unknown') }));
}
