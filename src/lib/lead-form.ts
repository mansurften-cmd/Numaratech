/** Sends every form built with LeadForm.astro: see there for what it promises. */
import { origin, reference } from './campaign';
import { whatsappLink } from './whatsapp';

type Control = HTMLInputElement | HTMLTextAreaElement;

/** The endpoint says "sent" only once the mail service has the message, which
 *  can take ten seconds. After the first of these a visitor is told so; after
 *  the second we stop waiting. In milliseconds. */
const EXPLAIN_AFTER = 2_000;
const GIVE_UP_AFTER = 30_000;

const MISSING: Record<string, string> = {
  name: 'Enter your name.',
  company: 'Enter the company name.',
  email: 'Enter your email address.',
  phone: 'Enter a phone or WhatsApp number.',
  message: 'Tell us what you need.',
  vat_trn: 'Choose yes or no.',
};
const WRONG: Record<string, string> = {
  email: 'Check this address. It should look like name@company.com.',
  phone: 'Check this number. It looks too short.',
};
/** How each field is introduced in the WhatsApp message. */
const SPOKEN: [name: string, label: string][] = [
  ['name', 'Name'],
  ['company', 'Company'],
  ['call_day', 'Day'],
  ['call_slot', 'Time'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['vat_trn', 'Registered for VAT'],
  ['message', 'Message'],
  ['check', 'E-invoicing'],
  ['services', 'Services'],
];

const spokenDay = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
    : value;

for (const form of document.querySelectorAll<HTMLFormElement>('form[data-lead]')) {
  const done = document.getElementById(`${form.id}-done`)!;
  const status = form.querySelector<HTMLElement>('[data-lead-status]')!;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const label = form.querySelector<HTMLElement>('[data-lead-submit]')!;
  const restingLabel = label.textContent;
  const wait = form.querySelector<HTMLElement>('[data-lead-wait]')!;
  const viaWhatsapp = form.parentElement!.querySelectorAll<HTMLAnchorElement>('[data-lead-whatsapp]');
  const spare = form.querySelector<HTMLAnchorElement>('[data-lead-whatsapp]')!;

  // We show the errors ourselves, beside each field. Without this script the
  // browser's own checks still apply.
  form.noValidate = true;
  for (const [name, value] of Object.entries(origin)) {
    const field = form.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`);
    if (field) field.value = value;
  }

  const controls = () =>
    Array.from(form.elements).filter(
      (el): el is Control => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.type !== 'hidden' && !el.disabled
    );

  const showError = (name: string, text: string) => {
    const place = form.querySelector<HTMLElement>(`[data-error="${name}"]`);
    if (place) place.textContent = text;
    for (const control of controls()) {
      if (control.name !== name) continue;
      if (text) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    }
  };

  /** The first thing wrong with each field, by name. */
  const problems = () => {
    const found = new Map<string, string>();
    for (const control of controls()) {
      const { name, value, validity } = control;
      if (!name || found.has(name)) continue;
      if (validity.valueMissing || (control.required && value.trim() === '')) found.set(name, MISSING[name] ?? 'Fill this in.');
      else if (validity.typeMismatch) found.set(name, WRONG[name] ?? 'Check this.');
      else if (name === 'phone' && value && (value.match(/\p{Nd}/gu) ?? []).length < 7) found.set(name, WRONG.phone);
    }
    return found;
  };

  /** The fields still marked wrong, which the line by the button counts. */
  const marked = new Set<string>();
  const count = () => {
    status.textContent = marked.size > 1 ? `${marked.size} fields need your attention.` : marked.size ? 'One field needs your attention.' : '';
  };
  const refuse = (found: Map<string, string>) => {
    for (const [name, text] of found) {
      showError(name, text);
      marked.add(name);
    }
    count();
    controls().find((control) => found.has(control.name))?.focus();
  };

  /** Everything typed, as a WhatsApp message ready to send. */
  const message = () => {
    const data = new FormData(form);
    const lines = SPOKEN.flatMap(([name, text]) => {
      // "Another day" is an empty radio button followed by the date picker,
      // so the answer is the first value that is not empty.
      const value = data.getAll(name).map((entry) => String(entry).trim()).find(Boolean);
      return value ? [`${text}: ${name === 'call_day' ? spokenDay(value) : value}`] : [];
    });
    if (reference) lines.push(`Ref: ${reference}`);
    return [form.dataset.opening, ...lines].join('\n').slice(0, 1800);
  };
  const offerWhatsapp = () => {
    const link = whatsappLink(form.dataset.whatsapp!, message());
    for (const a of viaWhatsapp) a.href = link;
  };

  let explaining = 0;
  const busy = (on: boolean) => {
    button.disabled = on;
    label.textContent = on ? 'Sending…' : restingLabel;
    window.clearTimeout(explaining);
    wait.hidden = true;
    if (on) explaining = window.setTimeout(() => (wait.hidden = false), EXPLAIN_AFTER);
  };

  /** "unknown" is no answer at all: the enquiry may have gone or not. */
  async function send(): Promise<'sent' | 'limit' | 'failed' | 'unknown' | string[]> {
    const body = new URLSearchParams();
    new FormData(form).forEach((value, name) => {
      if (typeof value === 'string' && value) body.append(name, value);
    });
    const giveUp = new AbortController();
    const timer = window.setTimeout(() => giveUp.abort(), GIVE_UP_AFTER);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body,
        signal: giveUp.signal,
        // Still goes if the visitor leaves the page at once.
        keepalive: true,
      });
      const reply = (await response.json()) as { ok?: boolean; error?: string; fields?: string[] };
      if (response.ok && reply.ok) return 'sent';
      if (reply.error === 'fields' && reply.fields?.length) return reply.fields;
      return reply.error === 'limit' ? 'limit' : 'failed';
    } catch {
      return navigator.onLine ? 'unknown' : 'failed';
    } finally {
      window.clearTimeout(timer);
    }
  }

  form.addEventListener('input', (event) => {
    const { name } = event.target as Control;
    if (!marked.delete(name)) return;
    showError(name, '');
    count();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    for (const name of marked) showError(name, '');
    marked.clear();
    status.textContent = '';
    spare.hidden = true;
    const found = problems();
    if (found.size) return refuse(found);

    busy(true);
    const outcome = await send();
    busy(false);
    offerWhatsapp();

    if (outcome === 'sent') {
      form.hidden = true;
      done.hidden = false;
      done.focus();
    } else if (Array.isArray(outcome)) {
      refuse(new Map(outcome.map((name) => [name, WRONG[name] ?? MISSING[name] ?? 'Check this.'])));
    } else {
      status.textContent = {
        limit: 'That is several messages in a minute. Wait a moment and try again, or use WhatsApp.',
        failed: 'That did not send. Nothing you typed is lost: try again, or use WhatsApp.',
        unknown: 'No answer came back, so we cannot say whether that sent. Nothing you typed is lost: try again, or use WhatsApp.',
      }[outcome];
      spare.hidden = false;
      button.focus();
    }
  });

  // Back from another page with the browser's own cached copy: a form that
  // was sent stays sent, and one that was not is ready again.
  window.addEventListener('pageshow', () => busy(false));
}
