/* NUMARATECH — /start/ landing page behaviour.
 *
 * Everything here is an enhancement: with JavaScript off, every button is a
 * working WhatsApp link, and with a Web3Forms key the form posts natively and
 * lands on the checklist. No analytics, no cookies, no third-party script.
 *
 *   1. Campaign capture  utm_* and gclid into the form's hidden fields
 *   2. Booking           pass the campaign tags on to a booking page
 *   3. Countdown         days to each e-invoicing date, in Dubai time
 *   4. Lead form         Web3Forms, or WhatsApp until a key is set
 *   5. Sticky call bar   phones only, never over the hero, form or footer
 */
(function () {
  'use strict';

  var doc = document;
  var WHATSAPP = 'https://wa.me/971529742697';

  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }

  /* Session storage can be missing or throw (private windows, blocked site
     data). Every read and write goes through these; the page works without. */
  var session = (function () {
    try {
      window.sessionStorage.setItem('__nt', '1');
      window.sessionStorage.removeItem('__nt');
      return window.sessionStorage;
    } catch (e) {
      return null;
    }
  })();
  function get(key) { try { return session ? session.getItem(key) : null; } catch (e) { return null; } }
  function set(key, value) { try { if (session) session.setItem(key, value); } catch (e) { /* ignore */ } }

  /* 1. Campaign capture ------------------------------------------------ */

  var KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'];
  var campaign = {};
  (function () {
    var params;
    try { params = new URLSearchParams(window.location.search); } catch (e) { params = null; }
    var fresh = {};
    var found = false;
    KEYS.forEach(function (key) {
      var value = params && params.get(key);
      if (value) { fresh[key] = value.slice(0, 200); found = true; }
    });
    // The latest tagged visit in this tab wins; an untagged reload keeps it.
    if (found) {
      campaign = fresh;
      set('nt_campaign', JSON.stringify(fresh));
    } else {
      try { campaign = JSON.parse(get('nt_campaign') || '{}') || {}; } catch (e) { campaign = {}; }
    }
    if (!get('nt_landing')) set('nt_landing', window.location.href.slice(0, 500));
    if (!get('nt_referrer')) set('nt_referrer', (doc.referrer || '').slice(0, 500));
  })();

  function fillHiddenFields(form) {
    KEYS.forEach(function (key) {
      var input = form.querySelector('input[name="' + key + '"]');
      if (input) input.value = campaign[key] || '';
    });
    var landing = form.querySelector('input[name="landing_page"]');
    var referrer = form.querySelector('input[name="referrer"]');
    if (landing) landing.value = get('nt_landing') || window.location.href.slice(0, 500);
    if (referrer) referrer.value = get('nt_referrer') || doc.referrer || '';
  }

  /* 2. Booking: a booking page (not WhatsApp) records utm_* on the booking */

  $$('[data-book]').forEach(function (a) {
    try {
      var url = new URL(a.href);
      if (url.hostname === 'wa.me') return;
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (key) {
        if (campaign[key]) url.searchParams.set(key, campaign[key]);
      });
      a.href = url.toString();
    } catch (e) { /* leave the link as it is */ }
  });

  /* 3. Countdown: whole days to each date, counted in Dubai ------------- */

  function dubaiToday() {
    try {
      var ymd = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(new Date());
      return Date.parse(ymd + 'T00:00:00Z');
    } catch (e) {
      var d = new Date();
      return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    }
  }
  var today = dubaiToday();
  function daysTo(iso) { return Math.round((Date.parse(iso + 'T00:00:00Z') - today) / 86400000); }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  $$('[data-days]').forEach(function (el) {
    var n = daysTo(el.getAttribute('data-days'));
    var live = el.getAttribute('data-kind') === 'live';
    if (n > 0) el.textContent = 'in ' + plural(n, 'day');
    else if (n === 0) el.textContent = 'today';
    else el.textContent = live ? 'in force' : 'passed';
  });

  var countdown = $('[data-countdown]');
  if (countdown) {
    var left = daysTo(countdown.getAttribute('data-countdown'));
    if (left >= 0) {
      $('[data-countdown-n]', countdown).textContent = left === 0 ? 'Today' : plural(left, 'day');
      $('[data-countdown-label]', countdown).textContent = left === 0
        ? 'is the last day to appoint a provider.'
        : 'left to appoint an accredited service provider.';
      countdown.hidden = false;
    }
  }

  /* 4. Lead form ------------------------------------------------------- */

  var sticky = $('[data-sticky]');
  var inView = { hero: true, form: false, footer: false };
  function updateBar() {
    var show = Boolean(sticky) && !inView.hero && !inView.form && !inView.footer;
    if (sticky) sticky.hidden = !show;
    doc.body.classList.toggle('has-bar', show);
  }

  var form = $('#lead-form');
  var done = $('#lead-done');
  if (form) {
    var endpoint = form.getAttribute('data-endpoint') || '';
    var status = $('[data-status]', form);
    var button = $('[data-submit]', form);
    var label = button ? button.textContent : '';

    var setStatus = function (message, isError) {
      if (!status) return;
      status.textContent = message;
      status.className = 'lp-status' + (isError ? ' lp-status--error' : '');
    };
    var busy = function (on) {
      if (!button) return;
      button.disabled = on;
      button.textContent = on ? 'Sending…' : label;
    };
    var finish = function () {
      form.hidden = true;
      if (done) { done.hidden = false; done.focus(); }
      updateBar();
    };
    var toWhatsApp = function (data) {
      var lines = [
        'Hello NUMARATECH, please send me the e-invoicing readiness checklist.',
        'Name: ' + (data.get('name') || ''),
        'Company: ' + (data.get('company') || ''),
        'Email: ' + (data.get('email') || ''),
        'Phone: ' + (data.get('phone') || ''),
        'VAT registered: ' + (data.get('vat_trn') || '')
      ];
      window.open(WHATSAPP + '?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      fillHiddenFields(form);
      var data = new FormData(form);

      // Honeypot ticked: a bot. Show success and send nothing.
      if (data.get('botcheck')) { finish(); return; }

      // No form key yet: hand the details to WhatsApp so the lead is not lost.
      if (!endpoint) { toWhatsApp(data); finish(); return; }

      busy(true);
      setStatus('', false);
      fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            if (!res.ok || body.success === false) throw new Error('HTTP ' + res.status);
          });
        })
        .then(finish)
        .catch(function () {
          busy(false);
          setStatus('That did not go through. Please try again, or message us on WhatsApp on +971 52 974 2697.', true);
        });
    });

    fillHiddenFields(form);
  }

  /* 5. Sticky call bar: phones only (CSS hides it from 48rem up) -------- */

  if (sticky && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        inView[entry.target.getAttribute('data-observe')] = entry.isIntersecting;
      });
      updateBar();
    }, { threshold: 0 });
    $$('[data-observe]').forEach(function (el) { observer.observe(el); });
  }
  updateBar();

  // Print every FAQ answer, not only the open ones.
  window.addEventListener('beforeprint', function () {
    $$('.lp-faq details').forEach(function (d) { d.open = true; });
  });
})();
