/**
 * The form endpoint, run in plain Node with a pretend mail service.
 * Run: node --test scripts/test/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleEnquiry, internationalNumber, clean, FORMS, NOT_SENT } from '../../worker/enquiry.ts';
import worker from '../../worker/index.ts';

const SITE = 'https://numaratech.me';
const NOW = new Date('2026-12-23T10:05:00Z'); // 14:05 in Dubai, a Wednesday

const good = {
  enquiry: { form: 'enquiry', name: 'Test Person', email: 'person@example.com', message: 'Line one\nLine two' },
  checklist: { form: 'checklist', name: 'Test Person', company: 'Example Trading LLC', email: 'person@example.com', vat_trn: 'yes' },
  call: { form: 'call', name: 'Test Person', phone: '050 123 4567', call_day: '2027-01-05', call_slot: 'Morning' },
};

/** A mailbox that records what it is given, or fails the way it is told to. */
function mailbox(fail = () => null) {
  const sent = [];
  return {
    sent,
    env: {
      ENQUIRY_TO: 'owner@example.com',
      ENQUIRY_MAIL: {
        async send(mail) {
          const error = fail(mail);
          if (error) throw error;
          sent.push(mail);
          return { messageId: 'test' };
        },
      },
    },
  };
}

function post(fields, { json = true, headers = {}, origin = SITE, body, method = 'POST' } = {}) {
  return new Request(`${SITE}/api/enquiry`, {
    method,
    headers: {
      ...(origin ? { Origin: origin } : {}),
      ...(json ? { Accept: 'application/json' } : { Accept: 'text/html' }),
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      Referer: `${SITE}/start/?utm_source=linkedin`,
      ...headers,
    },
    body: method === 'POST' ? (body ?? new URLSearchParams(fields).toString()) : undefined,
  });
}

/** Runs one request with the console captured, so logs can be inspected. */
async function run(request, env) {
  const logs = [];
  const { log, error } = console;
  console.log = (...a) => logs.push(a.join(' '));
  console.error = (...a) => logs.push(a.join(' '));
  try {
    return { res: await handleEnquiry(request, env, NOW), logs };
  } finally {
    Object.assign(console, { log, error });
  }
}

for (const [kind, fields] of Object.entries(good)) {
  test(`${kind}: a good submission is sent once and says so`, async () => {
    const { env, sent } = mailbox();
    const { res } = await run(post(fields), env);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'owner@example.com');
    assert.equal(sent[0].from.email, 'website@numaratech.me');
  });

  test(`${kind}: without JavaScript it lands on the right page`, async () => {
    const { env, sent } = mailbox();
    const { res } = await run(post(fields, { json: false }), env);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), FORMS[kind].sent);
    assert.equal(sent.length, 1);
  });

  for (const missing of FORMS[kind].required) {
    test(`${kind}: no ${missing}, no email, and the visitor is told`, async () => {
      const { env, sent } = mailbox();
      const { [missing]: _, ...rest } = fields;
      const { res } = await run(post(rest), env);
      assert.equal(res.status, 422);
      assert.deepEqual(await res.json(), { ok: false, error: 'fields', fields: [missing] });
      assert.equal(sent.length, 0);
    });
  }
}

test('the contact email reads properly and replies go to the visitor', async () => {
  const { env, sent } = mailbox();
  await run(post({ ...good.enquiry, company: 'Example LLC', phone: '+971 50 123 4567', utm_source: 'linkedin', utm_medium: 'social' }), env);
  const [mail] = sent;
  assert.equal(mail.subject, 'Website enquiry: Test Person, Example LLC');
  assert.deepEqual(mail.replyTo, { email: 'person@example.com', name: 'Test Person' });
  assert.match(mail.text, /^Phone: \+971 50 123 4567$/m);
  assert.match(mail.text, /MESSAGE\nLine one\nLine two/);
  assert.match(mail.html, /<a href="tel:\+971501234567"[^>]*>\+971 50 123 4567<\/a>/);
  assert.match(mail.html, /<a href="mailto:person@example\.com"/);
  assert.match(mail.html, /Line one<br>Line two/);
  assert.match(mail.text, /^Page: https:\/\/numaratech\.me\/start\/\?utm_source=linkedin$/m);
  assert.match(mail.text, /^Campaign: linkedin \/ social$/m);
  assert.match(mail.text, /Wednesday,? 23 December 2026/);
  assert.match(mail.text, /14:05, Dubai time/);
});

test('a call request puts the day and time in the subject', async () => {
  const { env, sent } = mailbox();
  await run(post(good.call), env);
  assert.equal(sent[0].subject, 'Call request: Test Person (Tuesday 5 January 2027, Morning)');
  assert.equal('replyTo' in sent[0], false);
});

test('ticked services arrive one to a line', async () => {
  const { env, sent } = mailbox();
  const body = `${new URLSearchParams(good.call)}&services=VAT+returns&services=Bookkeeping`;
  await run(post(null, { body }), env);
  assert.match(sent[0].text, /SERVICES TICKED\nVAT returns\nBookkeeping/);
});

test('both versions of the email carry the same facts, and link to nobody else', async () => {
  const { env, sent } = mailbox();
  await run(post({ ...good.checklist, phone: '0501234567', check: 'Below AED 50m\nProvider by 31 March 2027' }), env);
  const [{ text, html }] = sent;
  for (const fact of ['Test Person', 'Example Trading LLC', '0501234567', 'person@example.com', 'Below AED 50m', '31 March 2027']) {
    assert.ok(text.includes(fact), `the text version has no "${fact}"`);
    assert.ok(html.includes(fact), `the HTML version has no "${fact}"`);
  }
  const links = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length > 0 && links.every((href) => /^(tel|mailto):/.test(href)), links.join(' '));
});

test('what a visitor types is shown in the email, never run', async () => {
  const { env, sent } = mailbox();
  await run(post({ ...good.enquiry, name: '<img src=x onerror=alert(1)>', message: '<script>bad()</script> "quoted" & \'single\'' }), env);
  const [{ html, text }] = sent;
  assert.doesNotMatch(html, /<img|<script/i);
  assert.match(html, /&#60;script&#62;bad\(\)/);
  assert.match(text, /<script>bad\(\)<\/script> "quoted" & 'single'/);
});

test('a line break in a name cannot forge a header', async () => {
  const { env, sent } = mailbox();
  await run(post({ ...good.enquiry, name: 'Eve\r\nBcc: everyone@example.com' }), env);
  assert.doesNotMatch(sent[0].subject, /[\r\n]/);
  assert.doesNotMatch(sent[0].replyTo.name, /[\r\n]/);
});

test('Arabic names and messages survive', async () => {
  const { env, sent } = mailbox();
  await run(post({ ...good.enquiry, name: 'فاطمة خان', message: 'السلام عليكم، نحتاج إلى مساعدة' }), env);
  assert.match(sent[0].subject, /فاطمة خان/);
  assert.match(sent[0].text, /نحتاج إلى مساعدة/);
});

test('the trap never says "sent", and sends nothing', async () => {
  const { env, sent } = mailbox();
  const scripted = await run(post({ ...good.enquiry, botcheck: 'on' }), env);
  assert.equal((await scripted.res.json()).ok, false);
  const plain = await run(post({ ...good.enquiry, botcheck: 'on' }, { json: false }), env);
  assert.equal(plain.res.headers.get('location'), NOT_SENT);
  assert.equal(sent.length, 0);
});

test('a mail failure is never reported as sent', async () => {
  const failing = mailbox(() => Object.assign(new Error('person@example.com was refused'), { code: 'E_RECIPIENT_NOT_ALLOWED' }));
  const scripted = await run(post(good.enquiry), failing.env);
  assert.equal(scripted.res.status, 502);
  assert.deepEqual(await scripted.res.json(), { ok: false, error: 'delivery' });
  const plain = await run(post(good.enquiry, { json: false }), failing.env);
  assert.equal(plain.res.headers.get('location'), NOT_SENT);
});

test('a reply-to the mail service refuses does not lose the enquiry', async () => {
  const { env, sent } = mailbox((mail) => (mail.replyTo ? Object.assign(new Error('bad'), { code: 'E_VALIDATION_ERROR' }) : null));
  const { res } = await run(post(good.enquiry), env);
  assert.equal(res.status, 200);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Email: person@example\.com/);
});

test('a visitor who leaves while it is sending does not take the enquiry with them', async () => {
  const { env, sent } = mailbox();
  const { send } = env.ENQUIRY_MAIL;
  let accept;
  env.ENQUIRY_MAIL.send = (mail) => new Promise((go) => { accept = () => go(send(mail)); });
  const kept = [];
  const { log } = console;
  console.log = () => {};
  try {
    const answer = worker.fetch(post(good.enquiry), env, { waitUntil: (work) => kept.push(work) });
    // Cloudflare is asked to finish the work before there is an answer to give.
    assert.equal(kept.length, 1);
    while (!accept) await new Promise((go) => setImmediate(go));
    assert.equal(sent.length, 0);
    accept();
    await kept[0];
    assert.equal(sent.length, 1);
    assert.equal((await answer).status, 200);
  } finally {
    console.log = log;
  }
});

test('nothing a visitor types reaches the logs', async () => {
  const failing = mailbox(() => Object.assign(new Error('person@example.com was refused'), { code: 'E_X' }));
  const all = [
    ...(await run(post({ ...good.enquiry, phone: '0501234567' }), mailbox().env)).logs,
    ...(await run(post({ ...good.enquiry, email: 'not-an-email' }), mailbox().env)).logs,
    ...(await run(post(good.enquiry), failing.env)).logs,
  ].join('\n');
  assert.ok(all.includes('"outcome":"sent"'));
  for (const secret of ['Test Person', 'person@example.com', 'not-an-email', '0501234567', 'Line one']) {
    assert.ok(!all.includes(secret), `the logs contain "${secret}"`);
  }
});

test('other sites cannot post here', async () => {
  const { env, sent } = mailbox();
  assert.equal((await run(post(good.enquiry, { origin: 'https://example.com' }), env)).res.status, 403);
  assert.equal((await run(post(good.enquiry, { origin: 'null' }), env)).res.status, 403);
  const neither = post(good.enquiry, { origin: null, headers: { Referer: '' } });
  assert.equal((await run(neither, env)).res.status, 403);
  // A lookalike host in the Referer is not this site either.
  const lookalike = post(good.enquiry, { origin: null, headers: { Referer: 'https://numaratech.me.example.com/' } });
  assert.equal((await run(lookalike, env)).res.status, 403);
  assert.equal(sent.length, 0);
  // A same-site post that carries only a Referer is fine.
  assert.equal((await run(post(good.enquiry, { origin: null }), env)).res.status, 200);
});

test('only form posts, of a sane size, from a known form', async () => {
  const { env, sent } = mailbox();
  const get = await run(post(null, { method: 'GET' }), env);
  assert.equal(get.res.status, 405);
  assert.equal(get.res.headers.get('allow'), 'POST');
  assert.equal((await run(post(good.enquiry, { headers: { 'Content-Type': 'application/json' } }), env)).res.status, 415);
  assert.equal((await run(post({ ...good.enquiry, message: 'x'.repeat(70_000) }), env)).res.status, 413);
  assert.equal((await run(post({ ...good.enquiry, form: 'constructor' }), env)).res.status, 400);
  assert.equal((await run(post({ name: 'x' }), env)).res.status, 400);
  assert.equal(sent.length, 0);
});

test('too many in a minute is refused, and a broken limiter is not', async () => {
  const { env, sent } = mailbox();
  const no = { limit: async () => ({ success: false }) };
  const yes = { limit: async () => ({ success: true }) };
  const broken = { limit: async () => { throw new Error('down'); } };
  const refused = await run(post(good.enquiry), { ...env, PER_VISITOR: no, OVERALL: yes });
  assert.equal(refused.res.status, 429);
  assert.equal(refused.res.headers.get('retry-after'), '60');
  assert.equal((await run(post(good.enquiry), { ...env, PER_VISITOR: yes, OVERALL: no })).res.status, 429);
  assert.equal(sent.length, 0);
  assert.equal((await run(post(good.enquiry), { ...env, PER_VISITOR: broken })).res.status, 200);
  assert.equal(sent.length, 1);
});

test('every answer carries the security headers and is never cached', async () => {
  const { env } = mailbox();
  for (const request of [post(good.enquiry), post(good.enquiry, { json: false }), post(null, { method: 'GET' })]) {
    const { res } = await run(request, env);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
    assert.match(res.headers.get('strict-transport-security'), /max-age=63072000/);
  }
});

test('phone numbers become dial links only when they are certain', () => {
  const cases = {
    '+971 50 123 4567': '971501234567',
    '00971501234567': '971501234567',
    '050 123 4567': '971501234567',
    '050-123-4567': '971501234567',
    '50 123 4567': '971501234567',
    '971501234567': '971501234567',
    '+971 (0)50 123 4567': '971501234567',
    '+971 050 123 4567': '971501234567',
    '٠٥٠١٢٣٤٥٦٧': '971501234567',
    '+91 98765 43210': '919876543210',
    '+44 7700 900123': '447700900123',
    '04 123 4567': null, // a Dubai landline
    '98765 43210': null, // no country code
    'call me': null,
  };
  for (const [typed, expected] of Object.entries(cases)) assert.equal(internationalNumber(typed), expected, typed);
});

test('cleaning tidies text without damaging it', () => {
  assert.equal(clean('  a \u0000 b\t\tc  ', 50), 'a b c');
  assert.equal(clean('a\r\nb\n\n\n\n\n\nc', 50, true), 'a\nb\n\n\nc');
  assert.equal(clean('safe\u202Egnp.exe', 50), 'safegnp.exe');
  assert.equal(clean('👩‍💼👩‍💼', 1), '👩'); // cut between characters, never inside one
});
