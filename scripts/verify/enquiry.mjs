/** From visitor to enquiry: the landing page, every form, and the e-invoicing
 *  check, used the way a person uses them.
 *
 *  The browser's posts are answered here by the real endpoint, the same
 *  worker/enquiry.ts that runs at Cloudflare, with a pretend mailbox behind
 *  it. So one test covers the whole trip, from a tap to the finished email,
 *  and no mail is sent. */
import { handleEnquiry } from '../../worker/enquiry.ts';
import { CALENDAR_FILES, calendarHref } from '../../src/lib/calendar-files.ts';
import { PENALTY_SENTENCE, PHASES, READINESS, dubaiToday, longDate, timeLeft } from '../../src/lib/einvoicing.ts';
import { nextWorkingDays } from '../../src/lib/working-days.ts';
import { BASE, check, settle, still, until, visit, withPage } from './lib.mjs';

const NUMBER = 'https://wa.me/971529742697';
/** Reduced motion, because the site scrolls smoothly and the test tool will
 *  not press something that is still moving. */
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' };
const DESKTOP = { viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' };
const PERSON = { name: 'Layla Test', company: 'Example Trading LLC', email: 'layla@example.com', phone: '050 123 4567', message: 'Two licences.\nVAT is due on the 28th.' };

// The endpoint logs one line per post; those are not this suite's results.
for (const kind of ['log', 'error']) {
  const write = console[kind];
  console[kind] = (...words) => String(words[0]).startsWith('{"event":"enquiry') || write(...words);
}

/** A mailbox behind the real endpoint. `act` can make it misbehave: `refuse`
 *  the mail, be `busy`, be `offline`, answer nothing (`silent`), or take as
 *  long as the promise in `until`. */
async function postbox(page, act = {}) {
  const box = { emails: [], posts: [] };
  await page.route('**/api/enquiry', async (route) => {
    const request = route.request();
    const headers = await request.allHeaders();
    const body = request.postData() ?? '';
    box.posts.push({ headers, body, fields: new URLSearchParams(body) });
    if (act.offline) return route.abort('internetdisconnected');
    if (act.silent) return;
    const reply = await handleEnquiry(
      new Request(request.url(), {
        method: 'POST',
        headers: { origin: new URL(BASE).origin, referer: headers.referer ?? '', accept: headers.accept, 'content-type': headers['content-type'] },
        body,
      }),
      {
        ENQUIRY_TO: 'owner@example.com',
        ENQUIRY_MAIL: {
          async send(mail) {
            await act.until;
            if (act.refuse) throw new Error('refused');
            box.emails.push(mail);
            return {};
          },
        },
        PER_VISITOR: { limit: async () => ({ success: !act.busy }) },
      }
    );
    await route.fulfill({ status: reply.status, headers: Object.fromEntries(reply.headers), body: await reply.text() });
  });
  return box;
}

const messageOf = (href) => decodeURIComponent(href.split('?text=')[1] ?? '');
/** Every WhatsApp link on the page, by what it is for. */
const chats = (page) =>
  page.evaluate(() => [...document.querySelectorAll('a[href^="https://wa.me/"]')].map((a) => ({ kind: a.dataset.wa ?? '', href: a.href })));
const missingFrom = (text, wanted) => wanted.filter((w) => !text.includes(w));

/* ---------- the landing page ---------- */

check((t) =>
  withPage(PHONE, async (page) => {
    await visit(page, '/start/');
    const untouched = await chats(page);
    const messages = untouched.filter((c) => c.kind).map((c) => messageOf(c.href));
    t(
      '/start/: every WhatsApp link opens the right number with a complete message',
      untouched.length >= 8 && untouched.every((c) => c.href.startsWith(NUMBER)) && messages.every((m) => /^Hello NUMARATECH[,.] .+[.]$/s.test(m)),
      JSON.stringify(untouched)
    );
    t('/start/: before anything is answered, no message claims an answer', messages.every((m, i) => untouched.filter((c) => c.kind)[i].kind === 'plan' || !/E-invoicing: |readiness: |Services: |Ref: /.test(m)), messages.join(' || '));

    // The console: one question, and both dates follow it.
    const panel = () => page.evaluate(() => [...document.querySelectorAll('[data-einv-panel]')].filter((p) => p.checkVisibility()).map((p) => ({ band: p.dataset.einvPanel, text: p.textContent.replace(/\s+/g, ' '), calendar: p.querySelector('.einv__cal').getAttribute('href') })));
    const today = dubaiToday();
    const wants = (band) => [longDate(PHASES[band].provider), longDate(PHASES[band].live), timeLeft(PHASES[band].live, today), PENALTY_SENTENCE];
    const before = await panel();
    await page.locator('[name="einv-band"][value="over50"]').tap();
    const after = await panel();
    const spoken = await page.locator('[data-einv-spoken]').textContent();
    const right = (p, band) => p.length === 1 && p[0].band === band && !missingFrom(p[0].text, wants(band)).length && p[0].calendar === calendarHref(band);
    t('/start/ console: each answer shows its own two dates, time left, penalty and calendar file', right(before, 'under50') && right(after, 'over50'), JSON.stringify({ before, after }));
    t('/start/ console: a new answer is spoken', spoken.includes(longDate(PHASES.over50.live)) && spoken.includes(timeLeft(PHASES.over50.provider, today)), spoken);

    // Readiness ticks and services go into the messages and the forms.
    await page.locator('[data-ready] label').nth(0).tap();
    await page.locator('[data-ready] label').nth(2).tap();
    const score = (await page.locator('.lp-score__count').textContent()).replace(/\s+/g, ' ').trim();
    t('/start/ readiness: counts the ticks and names the next step still open', score === `2 of 6 in place. Next: ${READINESS[1].next}`, score);
    await page.locator('#service-1').check();
    const one = await page.locator('[data-quote-label]').textContent();
    await page.locator('#service-3').check();
    const two = await page.locator('[data-quote-label]').textContent();
    t('/start/ services: the button follows the ticks', one === 'Get a quote for this service' && two === 'Get a quote for 2 services', `${one} | ${two}`);

    const now = (await chats(page)).filter((c) => c.kind).map((c) => ({ kind: c.kind, text: messageOf(c.href) }));
    const facts = ['Revenue of AED 50 million or more', '2 of 6 steps in place. Not yet: correct customer', 'VAT returns; E-invoicing readiness and onboarding'];
    const wrong = now.flatMap(({ kind, text }) => (kind === 'partner' ? facts.filter((f) => text.includes(f)) : missingFrom(text, kind === 'plan' ? facts.slice(1) : facts)).map((f) => `${kind}: ${f}`));
    t('/start/: what was ticked is in every message to us, and in none from a partner firm', !wrong.length && now.length >= 8, wrong.join(' | '));
    const hidden = await page.evaluate(() => [...document.querySelectorAll('form[data-lead]')].map((f) => ({ check: f.elements.check.value, services: f.elements.services.value, said: f.querySelector('[data-lead-included]').textContent })));
    t(
      '/start/: both forms carry it too, and say so',
      hidden.length === 2 && hidden.every((h) => !missingFrom(h.check, facts.slice(0, 2)).length && h.services === facts[2] && h.said === 'Sent with this: your e-invoicing dates, the steps you ticked and the services you ticked.'),
      JSON.stringify(hidden)
    );
    await page.locator('[data-ready] label').nth(0).tap();
    await page.locator('[data-ready] label').nth(2).tap();
    for (const i of [1, 3]) await page.locator(`#service-${i}`).uncheck();
    t('/start/: unticking takes it all out again', (await chats(page)).filter((c) => c.kind).every((c) => !/readiness: |Services: |quote for: /.test(messageOf(c.href))), JSON.stringify(await chats(page)));
  })
);

// The phone bar repeats the two actions, and never sits on a form.
check((t) =>
  withPage(PHONE, async (page) => {
    await visit(page, '/start/');
    const bar = async (selector) => {
      await page.evaluate((s) => (s ? document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }) : scrollTo({ top: 0, behavior: 'instant' })), selector);
      await still(page);
      return page.locator('[data-bar]').isVisible();
    };
    const got = { top: await bar(null), services: await bar('#services li:nth-child(3)'), proof: await bar('#proof .lp-cases'), checklist: await bar('#lead'), call: await bar('#call-form'), footer: await bar('#privacy') };
    t('/start/ phone bar: shown while reading, away from the top, both forms and the footer', !got.top && got.services && got.proof && !got.checklist && !got.call && !got.footer, JSON.stringify(got));
  })
);

// Campaign tags: from the advert's link, through the visit, into the enquiry.
check((t) =>
  withPage(PHONE, async (page, context) => {
    const box = await postbox(page);
    await visit(page, '/start/?utm_source=linkedin&utm_medium=paid&utm_campaign=jan-einvoicing&gclid=abc123');
    const refs = (await chats(page)).filter((c) => c.kind).map((c) => messageOf(c.href));
    t('campaign: every WhatsApp message from /start/ ends with its name', refs.length >= 8 && refs.every((m) => m.endsWith('\nRef: linkedin / jan-einvoicing')), refs.join(' || '));
    await visit(page, '/fees/');
    await visit(page, '/contact/');
    for (const key of ['name', 'email', 'message']) await page.locator(`#enquiry-${key}`).fill(PERSON[key]);
    await page.locator('#enquiry button[type="submit"]').click();
    await page.locator('#enquiry-done').waitFor({ state: 'visible' });
    const email = box.emails[0]?.text ?? '';
    const lost = missingFrom(email, ['Campaign: linkedin / paid / jan-einvoicing', 'Google ad click: abc123', `First page: ${BASE}/start/?utm_source=linkedin`, `Page: ${BASE}/contact/`]);
    t('campaign: still in the email when the enquiry comes two pages later', !lost.length, `missing ${lost.join(' | ')} from:\n${email}`);
    t('no cookies, even after a campaign visit and an enquiry', (await context.cookies()).length === 0, JSON.stringify(await context.cookies()));
  })
);

/* ---------- the forms ---------- */

const FORMS = [
  { route: '/start/', id: 'lead', required: ['name', 'email'], subject: 'Checklist request: Layla Test, Example Trading LLC', fill: ['name', 'email', 'company', 'phone'], done: /checklist is ready/i },
  { route: '/start/', id: 'call-form', required: ['name', 'phone'], subject: /^Call request: Layla Test, Example Trading LLC \(.+, any time\)$/, fill: ['name', 'phone', 'company'], done: /Request sent/ },
  { route: '/contact/', id: 'call', required: ['name', 'phone'], subject: /^Call request: Layla Test, Example Trading LLC \(.+, any time\)$/, fill: ['name', 'phone', 'company'], done: /Request sent/ },
  { route: '/contact/', id: 'enquiry', required: ['name', 'email', 'message'], subject: 'Website enquiry: Layla Test', fill: ['name', 'email', 'phone', 'message'], done: /Expect a reply/ },
];

for (const form of FORMS) {
  const where = `${form.route}#${form.id}`;
  const field = (page, name) => page.locator(`#${form.id}-${name}`);
  const send = (page) => page.locator(`#${form.id} button[type="submit"]`).click();
  const fill = async (page) => {
    for (const name of form.fill) await field(page, name).fill(PERSON[name]);
  };
  /** The browser finds most mistakes itself and answers at once; the endpoint
   *  finds the rest, and its answer takes a moment. */
  const answered = (page) => page.waitForFunction((id) => document.querySelector(`#${id} [data-lead-status]`).textContent, form.id, { timeout: 5000 }).catch(() => {});
  const typed = form.fill.map((name) => PERSON[name]);
  const state = (page) =>
    page.evaluate((id) => {
      const el = document.getElementById(id);
      const done = document.getElementById(`${id}-done`);
      return {
        form: el.checkVisibility(),
        done: done.checkVisibility() ? done.innerText : '',
        focus: document.activeElement === done ? 'done' : (document.activeElement?.id ?? ''),
        status: el.querySelector('[data-lead-status]').textContent,
        errors: Object.fromEntries([...el.querySelectorAll('[data-error]')].filter((e) => e.textContent).map((e) => [e.dataset.error, e.textContent])),
        invalid: [...el.querySelectorAll('[aria-invalid="true"]')].map((e) => e.name),
        chat: [...el.parentElement.querySelectorAll('[data-lead-whatsapp]')].filter((a) => a.checkVisibility()).map((a) => a.href),
        ready: !el.querySelector('button[type="submit"]').disabled,
        wait: el.querySelector('[data-lead-wait]').checkVisibility() ? el.querySelector('[data-lead-wait]').innerText : '',
      };
    }, form.id);

  // Mistakes: named beside the field, nothing sent, nothing lost.
  check((t) =>
    withPage(PHONE, async (page) => {
      const box = await postbox(page);
      await visit(page, form.route);
      await send(page);
      await answered(page);
      const empty = await state(page);
      t(
        `${where} empty: each required field says what it needs, the first has focus, nothing is sent`,
        form.required.every((n) => empty.errors[n]) && Object.keys(empty.errors).length === form.required.length && String(empty.invalid) === String(form.required) && empty.focus === `${form.id}-${form.required[0]}` && /fields? needs? your attention/.test(empty.status) && !box.posts.length,
        JSON.stringify(empty)
      );
      await field(page, form.required[0]).fill(PERSON[form.required[0]]);
      const left = form.required.length - 1;
      const fewer = await state(page);
      t(`${where}: the count of mistakes goes down as they are put right`, fewer.status.startsWith(left === 1 ? 'One field needs' : `${left} fields need`) && !fewer.errors[form.required[0]] && Object.keys(fewer.errors).length === left, JSON.stringify(fewer));
      await fill(page);
      const wrong = form.fill.includes('email') ? ['email', 'layla@example'] : ['phone', '12345'];
      await field(page, wrong[0]).fill(wrong[1]);
      await send(page);
      await answered(page);
      const m = await state(page);
      // The browser accepts "layla@example"; the endpoint does not, and its
      // answer has to land on the right field.
      t(`${where} with a wrong ${wrong[0]}: said beside that field, the rest kept`, Object.keys(m.errors).join() === wrong[0] && /^Check this/.test(m.errors[wrong[0]]) && m.focus === `${form.id}-${wrong[0]}` && !box.emails.length && (await field(page, 'name').inputValue()) === PERSON.name, JSON.stringify(m));
      await field(page, wrong[0]).fill(PERSON[wrong[0]]);
      const put = await state(page);
      t(`${where}: the error goes as soon as the field is changed`, !Object.keys(put.errors).length && !put.invalid.length && !put.status, JSON.stringify(put));
    })
  );

  // Sent: the email says everything, and the thank-you takes focus.
  check((t) =>
    withPage(PHONE, async (page) => {
      const box = await postbox(page);
      await visit(page, form.route);
      await fill(page);
      if (form.id === 'lead') await page.locator('#lead [name="vat_trn"][value="yes"]').tap();
      const day = nextWorkingDays(dubaiToday(), 5)[2];
      const call = form.id.startsWith('call');
      if (call) await page.locator(`#${form.id} [name="call_day"][value="${day.iso}"]`).tap();
      await send(page);
      await page.locator(`#${form.id}-done`).waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      const m = await state(page);
      const email = box.emails[0];
      const spokenDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day.iso}T00:00:00Z`));
      const wanted = [...typed, ...(call ? [day.date.split(' ')[0]] : []), ...(form.id === 'lead' ? ['Registered for VAT: yes'] : [])];
      const subject = email && (form.subject instanceof RegExp ? form.subject.test(email.subject) : email.subject === form.subject);
      t(`${where} sent: one email, with everything typed in it`, box.emails.length === 1 && subject && !missingFrom(email.text, wanted).length && !missingFrom(email.html, ['Layla Test']).length && (form.fill.includes('email') ? email.replyTo?.email === PERSON.email : true), JSON.stringify({ subject: email?.subject, missing: missingFrom(email?.text ?? '', wanted), posts: box.posts.length }));
      t(`${where} sent: the thank-you replaces the form and takes focus`, !m.form && form.done.test(m.done) && m.focus === 'done', JSON.stringify(m));
      const chat = messageOf(m.chat[0] ?? '');
      t(`${where} sent: the same details are one tap away on WhatsApp`, m.chat.length === 1 && m.chat[0].startsWith(`${NUMBER}?text=`) && !missingFrom(chat, [...typed, ...(call ? [spokenDay] : [])]).length, chat);
    })
  );

  // Not sent: said plainly, nothing lost, and another way through.
  check(async (t) => {
    const outcomes = {
      'the mail service refuses it': [{ refuse: true }, /did not send/],
      'there is no connection': [{ offline: true }, /did not send/],
      'there are too many in a minute': [{ busy: true }, /several messages in a minute/],
    };
    await Promise.all(
      Object.entries(outcomes).map(([when, [act, says]]) =>
        withPage(PHONE, async (page) => {
          await postbox(page, act);
          await visit(page, form.route);
          await fill(page);
          if (act.offline) await page.context().setOffline(true);
          await send(page);
          await answered(page);
          const m = await state(page);
          const kept = await Promise.all(form.fill.map((name) => field(page, name).inputValue()));
          t(`${where} when ${when}: says so, keeps what was typed, offers WhatsApp with all of it`, m.form && !m.done && says.test(m.status) && m.ready && String(kept) === String(typed) && m.chat.length === 1 && !missingFrom(messageOf(m.chat[0]), typed).length, JSON.stringify({ ...m, kept }));
        })
      )
    );
  });

  // Slow: explained while it lasts, and never called "not sent" when all we
  // know is that no answer came. The page's own clock is moved on by hand.
  check((t) =>
    withPage(PHONE, async (page) => {
      let accept;
      const act = { until: new Promise((go) => { accept = go; }) };
      const box = await postbox(page, act);
      await page.clock.install();
      await visit(page, form.route);
      await fill(page);
      await send(page);
      const first = await state(page);
      await page.clock.fastForward(2_000);
      const slow = await state(page);
      accept();
      await page.locator(`#${form.id}-done`).waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
      const after = await state(page);
      const says = /Still sending\. This usually takes about ten seconds\./;
      t(
        `${where} when the mail service is slow: says how long it takes, cannot be sent twice, then thanks`,
        !first.wait && !first.ready && says.test(slow.wait) && /open the checklist now/.test(slow.wait) === (form.id === 'lead') && !slow.ready && !after.wait && form.done.test(after.done) && box.posts.length === 1,
        JSON.stringify({ first, slow, after, posts: box.posts.length })
      );
    })
  );
  check((t) =>
    withPage(PHONE, async (page) => {
      const box = await postbox(page, { silent: true });
      await page.clock.install();
      await visit(page, form.route);
      await fill(page);
      await send(page);
      await until(() => box.posts.length, Boolean);
      await page.clock.fastForward(29_000);
      const patient = await state(page);
      await page.clock.fastForward(1_100);
      await answered(page);
      const m = await state(page);
      t(
        `${where} when no answer comes: stops after 30 s, says it cannot tell, offers WhatsApp with all of it`,
        patient.wait && !patient.status && !m.wait && /^No answer came back/.test(m.status) && !/did not send/.test(m.status) && m.ready && m.form && m.chat.length === 1 && !missingFrom(messageOf(m.chat[0]), typed).length,
        JSON.stringify({ patient, m })
      );
    })
  );

  // JavaScript off: an ordinary form, checked by the browser, answered by a page.
  check((t) =>
    withPage({ ...PHONE, javaScriptEnabled: false }, async (page) => {
      const box = await postbox(page);
      await visit(page, form.route);
      const attributes = await page.evaluate(
        ([id, names]) => {
          const el = document.getElementById(id);
          return { method: el.method, action: el.getAttribute('action'), required: names.every((n) => el.elements[n].required), done: document.getElementById(`${id}-done`).checkVisibility() };
        },
        [form.id, form.required]
      );
      await fill(page);
      await send(page);
      const lands = form.id === 'lead' ? '/insights/uae-e-invoicing-readiness-checklist/' : '/contact/sent/';
      await page.waitForURL(`**${lands}`, { timeout: 5000 }).catch(() => {});
      t(
        `${where} with JavaScript off: posts as an ordinary form and lands on ${lands}`,
        attributes.method === 'post' && attributes.action === '/api/enquiry' && attributes.required && !attributes.done && box.emails.length === 1 && !missingFrom(box.emails[0].text, typed).length && new URL(page.url()).pathname === lands,
        JSON.stringify({ attributes, url: page.url(), emails: box.emails.length })
      );
    })
  );
}

// The call form offers working days that have not passed, and "another day".
check((t) =>
  withPage(PHONE, async (page) => {
    const box = await postbox(page);
    await visit(page, '/contact/');
    const chips = await page.evaluate(() => [...document.querySelectorAll('#call [name="call_day"][type="radio"]')].map((r) => r.value));
    const expected = nextWorkingDays(dubaiToday(), 5).map((d) => d.iso);
    const picker = page.locator('#call [data-call-date]');
    const before = await picker.isVisible();
    await page.locator('#call [name="call_day"][value=""]').tap();
    const chosen = nextWorkingDays(dubaiToday(), 15)[14].iso;
    await picker.fill(chosen);
    await page.locator('#call [name="call_slot"][value="afternoon"]').tap();
    await page.locator('#call-name').fill(PERSON.name);
    await page.locator('#call-phone').fill(PERSON.phone);
    await page.locator('#call button[type="submit"]').click();
    await page.locator('#call-done').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    const posted = box.posts[0]?.fields.getAll('call_day') ?? [];
    t('call form: the next five working days, or any other by date', String(chips) === String([...expected, '']) && !before && String(posted) === chosen && /afternoon/.test(box.emails[0]?.subject ?? ''), JSON.stringify({ chips, before, posted, subject: box.emails[0]?.subject }));
  })
);

/* ---------- the e-invoicing check ---------- */

check((t) =>
  withPage(PHONE, async (page) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await visit(page, '/tools/e-invoicing-check/');
    const pick = (name, value) => page.locator(`#ec-form [name="${name}"][value="${value}"]`).tap();
    const read = () =>
      page.evaluate(() => ({
        status: document.querySelector('[data-ec-out]').dataset.status,
        headline: document.querySelector('[data-ec-headline]').textContent,
        asked: [...document.querySelectorAll('[data-ec-question]')].filter((q) => q.checkVisibility()).map((q) => q.dataset.ecQuestion).join(),
        dates: [...document.querySelectorAll('[data-ec-band]')].filter((b) => b.checkVisibility()).map((b) => b.dataset.ecBand).join(),
        cost: document.querySelector('[data-ec-cost]').checkVisibility(),
        chat: document.querySelector('[data-ec-actions]').checkVisibility() ? decodeURIComponent(document.querySelector('[data-ec-whatsapp]').href.split('?text=')[1]) : '',
        calendar: document.querySelector('[data-ec-calendar]').checkVisibility() ? document.querySelector('[data-ec-calendar]').getAttribute('href') : '',
        spoken: document.querySelector('[data-ec-spoken]').textContent,
      }));

    const start = await read();
    t('e-invoicing check: starts with three questions and claims nothing', start.status === 'incomplete' && start.asked === 'who,sells,revenue' && !start.dates && !start.cost && !start.chat && !start.spoken, JSON.stringify(start));

    await pick('who', 'company');
    await pick('sells', 'business');
    await pick('revenue', 'under50');
    const within = await read();
    t(
      'e-invoicing check, a company below AED 50m: in scope, with its dates, the cost, a calendar file and a message',
      within.status === 'in' && within.dates === 'under50' && within.cost && within.calendar === calendarHref('under50') && !missingFrom(within.chat, [longDate(PHASES.under50.provider), longDate(PHASES.under50.live)]).length && within.spoken.includes(longDate(PHASES.under50.live)),
      JSON.stringify(within)
    );
    await pick('sells', 'consumer');
    const asks = await read();
    await pick('buys', 'yes');
    const shop = await read();
    await pick('buys', 'no');
    const none = await read();
    t('e-invoicing check, consumer sales only: asks about purchases, and only buying nothing takes you out', asks.status === 'incomplete' && /buys/.test(asks.asked) && shop.status === 'in' && none.status === 'outside' && !none.dates && !none.calendar && /buy nothing/.test(none.chat), JSON.stringify({ asks, shop, none }));
    await pick('who', 'individual');
    await pick('vat', 'no');
    const alone = await read();
    t('e-invoicing check, an individual outside VAT: out of scope for now, and no further questions', alone.status === 'outside' && alone.asked === 'who,vat' && /appear to be out of scope for now/.test(alone.headline), JSON.stringify(alone));
    await page.locator('[data-ec-reset]').click();
    await still(page);
    const cleared = await read();
    t('e-invoicing check: Start again clears it and goes back to the first question', cleared.status === 'incomplete' && cleared.asked === 'who,sells,revenue' && (await page.evaluate(() => document.activeElement?.name === 'who')) && !errors.length, JSON.stringify({ cleared, errors }));
  })
);

check((t) =>
  withPage({ ...PHONE, javaScriptEnabled: false }, async (page) => {
    await visit(page, '/tools/e-invoicing-check/');
    const m = await page.evaluate(() => ({ form: document.getElementById('ec-form').checkVisibility(), text: document.querySelector('main').innerText.replace(/\s+/g, ' ') }));
    const wanted = ['This check needs JavaScript', ...Object.values(PHASES).flatMap((p) => [longDate(p.provider), longDate(p.live)]), 'AED 50,000 in any twelve consecutive months'];
    t('e-invoicing check with JavaScript off: says so, hides the questions, and the tables still answer', !m.form && !missingFrom(m.text, wanted).length, JSON.stringify({ form: m.form, missing: missingFrom(m.text, wanted) }));
  })
);

/* ---------- calendar files, contact links, print ---------- */

check((t) =>
  withPage({}, async (page) => {
    const bad = [];
    for (const [band, name] of Object.entries(CALENDAR_FILES)) {
      const response = await page.request.get(BASE + calendarHref(band));
      const type = response.headers()['content-type'] ?? '';
      const file = await response.text();
      const starts = [...file.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((m) => m[1]);
      const dates = [PHASES[band].provider, PHASES[band].live].map((d) => d.replaceAll('-', ''));
      if (!response.ok() || !/text\/calendar/.test(type)) bad.push(`${name}: ${response.status()} ${type}`);
      if (!starts.length || starts.some((d) => !dates.includes(d)) || !starts.includes(dates[1])) bad.push(`${name}: events on ${starts}`);
      if (!file.startsWith('BEGIN:VCALENDAR\r\n') || !file.endsWith('END:VCALENDAR\r\n') || /[^\r]\n/.test(file)) bad.push(`${name}: not well formed`);
    }
    t('calendar files: served as calendars, with the statutory dates in them', !bad.length, bad.join(' | '));
  })
);

check(async (t) => {
  const bad = [];
  await Promise.all(
    ['/', '/contact/', '/start/', '/contact/not-sent/', '/partners/'].map((route) =>
      withPage(PHONE, async (page) => {
        await visit(page, route);
        const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="tel:"], a[href^="mailto:"], a[href^="https://wa.me/"]')].map((a) => a.getAttribute('href')));
        const wrong = links.filter((h) => !/^(tel:\+971529742697|mailto:mansur@numaratech\.me(\?.*)?|https:\/\/wa\.me\/971529742697(\?text=[^"]+)?)$/.test(h));
        for (const kind of ['tel:', 'mailto:', 'https://wa.me/']) if (!links.some((h) => h.startsWith(kind))) wrong.push(`no ${kind} link`);
        if (wrong.length) bad.push(`${route}: ${wrong.join(', ')}`);
      })
    )
  );
  t('telephone, email and WhatsApp: present and right on the five pages people contact us from', !bad.length, bad.join(' | '));
});

check((t) =>
  withPage(DESKTOP, async (page) => {
    await visit(page, '/start/');
    // A PDF fires the same events as printing on paper.
    await page.evaluate(() => addEventListener('beforeprint', () => { window.openInPrint = document.querySelectorAll('.lp-faq details[open]').length; }));
    await page.pdf({ format: 'A4' });
    const m = await page.evaluate(() => ({ during: window.openInPrint, all: document.querySelectorAll('.lp-faq details').length, after: document.querySelectorAll('.lp-faq details[open]').length }));
    await page.emulateMedia({ media: 'print' });
    await settle(page);
    const shown = await page.evaluate(() => ['.lp-panel', '.lp-quote', '.lp-qr', '.lp-ctas', '.lp-sticky'].filter((s) => [...document.querySelectorAll(s)].some((e) => e.checkVisibility())));
    t('print /start/: every answer opens for the page and closes after; forms and buttons left out', m.during === m.all && m.after === 0 && !shown.length, JSON.stringify({ m, shown }));
  })
);
