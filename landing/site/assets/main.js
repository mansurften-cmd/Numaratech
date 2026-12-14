/* NUMARATECH landing page — behaviour.
 *
 * Everything here is an enhancement: with JavaScript off, every button is a
 * working WhatsApp link and the form posts straight to its endpoint.
 *
 *   1. Campaign capture   utm_* and gclid into the form's hidden fields
 *   2. Booking            "Book a call" -> Calendly when one is set
 *   3. Countdown          days to each e-invoicing date, in Dubai time
 *   4. Analytics          GA4 / Google Ads, loaded only after consent
 *   5. Lead form          Formspree or Google Sheets, with a WhatsApp fallback
 *   6. Sticky call bar    phones only, never over the hero, form or footer
 */
(function () {
  'use strict';

  var C = window.NT_CONFIG || {};
  var doc = document;
  var WHATSAPP = 'https://wa.me/971529742697';

  function $(sel, root) { return (root || doc).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }

  // The two fixed bars at the foot of the screen. Declared first because the
  // consent bar can open before the sticky bar's observer is set up.
  var sticky = $('[data-sticky]');
  var consentBar = $('[data-consent]');
  var inView = { hero: true, form: false, footer: false };

  function updateBars() {
    var consentOpen = Boolean(consentBar) && !consentBar.hidden;
    var showSticky = Boolean(sticky) && !consentOpen && !inView.hero && !inView.form && !inView.footer;
    if (sticky) sticky.hidden = !showSticky;
    doc.body.classList.toggle('has-bar', showSticky || consentOpen);
  }

  /* Storage can be missing or throw (private windows, blocked site data).
     Every read and write goes through these, and the page works without. */
  function storage(kind) {
    try {
      var s = window[kind];
      s.setItem('__nt', '1');
      s.removeItem('__nt');
      return s;
    } catch (e) {
      return null;
    }
  }
  var session = storage('sessionStorage');
  var local = storage('localStorage');
  function get(store, key) { try { return store ? store.getItem(key) : null; } catch (e) { return null; } }
  function set(store, key, value) { try { if (store) store.setItem(key, value); } catch (e) { /* ignore */ } }

  /* ------------------------------------------------------------------ */
  /* 1. Campaign capture                                                */
  /* ------------------------------------------------------------------ */

  var CAMPAIGN_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'];
  var campaign = {};
  (function captureCampaign() {
    var params;
    try { params = new URLSearchParams(window.location.search); } catch (e) { params = null; }
    var fresh = {};
    var found = false;
    CAMPAIGN_KEYS.forEach(function (key) {
      var value = params && params.get(key);
      if (value) { fresh[key] = value.slice(0, 200); found = true; }
    });
    // The latest tagged visit in this tab wins; an untagged reload keeps it.
    if (found) {
      campaign = fresh;
      set(session, 'nt_campaign', JSON.stringify(fresh));
    } else {
      try { campaign = JSON.parse(get(session, 'nt_campaign') || '{}') || {}; } catch (e) { campaign = {}; }
    }
    if (!get(session, 'nt_landing')) set(session, 'nt_landing', window.location.href.slice(0, 500));
    if (!get(session, 'nt_referrer')) set(session, 'nt_referrer', (doc.referrer || '').slice(0, 500));
  })();

  function fillHiddenFields(form) {
    CAMPAIGN_KEYS.forEach(function (key) {
      var input = form.querySelector('input[name="' + key + '"]');
      if (input) input.value = campaign[key] || '';
    });
    var landing = form.querySelector('input[name="landing_page"]');
    var referrer = form.querySelector('input[name="referrer"]');
    if (landing) landing.value = get(session, 'nt_landing') || window.location.href.slice(0, 500);
    if (referrer) referrer.value = get(session, 'nt_referrer') || doc.referrer || '';
  }

  /* ------------------------------------------------------------------ */
  /* 2. Booking                                                         */
  /* ------------------------------------------------------------------ */

  if (C.calendlyUrl) {
    var booking;
    try {
      booking = new URL(C.calendlyUrl);
      // Calendly records utm_* on the booking, so a call can be traced to its ad.
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (key) {
        if (campaign[key]) booking.searchParams.set(key, campaign[key]);
      });
      $$('[data-book]').forEach(function (a) { a.href = booking.toString(); });
      $$('[data-if="booking"]').forEach(function (el) { el.hidden = false; });
    } catch (e) { /* malformed URL in config: keep the WhatsApp fallback */ }
  }

  /* ------------------------------------------------------------------ */
  /* 3. Countdown — whole days to each date, counted in Dubai             */
  /* ------------------------------------------------------------------ */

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

  /* ------------------------------------------------------------------ */
  /* 4. Analytics — nothing loads, and no cookie is set, until consent    */
  /* ------------------------------------------------------------------ */

  var analyticsConfigured = Boolean(C.ga4Id || C.adsId);
  var gtagLoaded = false;

  function loadAnalytics() {
    if (gtagLoaded || !analyticsConfigured) return;
    gtagLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    if (C.ga4Id) window.gtag('config', C.ga4Id);
    if (C.adsId) window.gtag('config', C.adsId);
    var s = doc.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(C.ga4Id || C.adsId);
    doc.head.appendChild(s);
  }

  function track(event, label, params) {
    if (!gtagLoaded || typeof window.gtag !== 'function') return;
    window.gtag('event', event, params || {});
    var conversion = C.adsLabels && C.adsLabels[label];
    if (C.adsId && conversion) {
      window.gtag('event', 'conversion', { send_to: C.adsId + '/' + conversion });
    }
  }

  function showConsent(show) {
    if (!consentBar) return;
    consentBar.hidden = !show;
    updateBars();
  }

  if (analyticsConfigured) {
    $$('[data-if="analytics"]').forEach(function (el) { el.hidden = false; });
    var choice = get(local, 'nt_consent');
    if (choice === 'granted') loadAnalytics();
    else if (choice !== 'denied') showConsent(true);

    var accept = $('[data-consent-accept]');
    var decline = $('[data-consent-decline]');
    var reset = $('[data-consent-reset]');
    if (accept) accept.addEventListener('click', function () {
      set(local, 'nt_consent', 'granted');
      showConsent(false);
      loadAnalytics();
    });
    if (decline) decline.addEventListener('click', function () {
      set(local, 'nt_consent', 'denied');
      showConsent(false);
    });
    if (reset) reset.addEventListener('click', function () {
      // Withdrawing consent after gtag has loaded needs a reload to unload it.
      var wasGranted = get(local, 'nt_consent') === 'granted';
      try { if (local) local.removeItem('nt_consent'); } catch (e) { /* ignore */ }
      if (wasGranted) { window.location.reload(); return; }
      showConsent(true);
    });
  }

  // One listener for every tracked link: WhatsApp, booking, phone, readiness.
  var EVENTS = {
    whatsapp: 'whatsapp_click',
    booking: 'booking_click',
    phone: 'phone_click',
    readiness: 'readiness_click'
  };
  doc.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-track]') : null;
    if (!el) return;
    var kind = el.getAttribute('data-track');
    track(EVENTS[kind] || kind, kind, { link_location: el.getAttribute('data-track-loc') || '' });
  });

  /* ------------------------------------------------------------------ */
  /* 5. Lead form                                                       */
  /* ------------------------------------------------------------------ */

  var form = $('#lead-form');
  var done = $('#lead-done');

  if (form) {
    var action = form.getAttribute('action') || '';
    var isSheets = /^https:\/\/script\.google\.com\//.test(action);
    var configured = /^https:\/\//.test(action) && !/YOUR_FORM_ID|YOUR_SCRIPT_ID/.test(action);
    var status = $('[data-status]', form);
    var button = $('[data-submit]', form);
    var buttonLabel = button ? button.textContent : '';

    if (isSheets) $$('[data-form-provider]').forEach(function (el) { el.textContent = 'Google (Google Sheets)'; });

    function setStatus(message, isError) {
      if (!status) return;
      status.textContent = message;
      status.className = 'lp-status' + (isError ? ' lp-status--error' : '');
    }

    function busy(on) {
      if (!button) return;
      button.disabled = on;
      button.textContent = on ? 'Sending…' : buttonLabel;
    }

    function finish() {
      form.hidden = true;
      if (done) {
        done.hidden = false;
        done.focus();
      }
      updateBars();
    }

    function whatsappFallback(data) {
      var lines = [
        'Hello NUMARATECH, please send me the e-invoicing readiness checklist.',
        'Name: ' + (data.get('name') || ''),
        'Company: ' + (data.get('company') || ''),
        'Email: ' + (data.get('email') || ''),
        'Phone: ' + (data.get('phone') || ''),
        'VAT registered: ' + (data.get('vat_trn') || '')
      ];
      window.open(WHATSAPP + '?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      fillHiddenFields(form);
      var data = new FormData(form);

      // Honeypot filled: a bot. Show success and send nothing.
      if (data.get('_gotcha')) { finish(); return; }

      if (!configured) {
        // No endpoint yet: hand the details to WhatsApp so the lead is not lost.
        whatsappFallback(data);
        track('generate_lead', 'lead', { method: 'whatsapp_fallback' });
        finish();
        return;
      }

      busy(true);
      setStatus('', false);

      var request = isSheets
        // Apps Script answers with a redirect that a browser cannot read
        // cross-origin, so the request is sent opaque: a network error is
        // the only failure it can report.
        ? fetch(action, { method: 'POST', mode: 'no-cors', body: new URLSearchParams(data) })
        : fetch(action, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
            .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); });

      request
        .then(function () {
          track('generate_lead', 'lead', { method: isSheets ? 'google_sheets' : 'formspree' });
          finish();
        })
        .catch(function () {
          busy(false);
          setStatus('That did not go through. Please try again, or message us on WhatsApp on +971 52 974 2697.', true);
        });
    });

    // Fill the hidden fields on load too, for the no-fetch path in old browsers.
    fillHiddenFields(form);
  }

  /* ------------------------------------------------------------------ */
  /* 6. Sticky call bar — phones only (CSS hides it from 48rem up)        */
  /* ------------------------------------------------------------------ */

  if (sticky && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        inView[entry.target.getAttribute('data-observe')] = entry.isIntersecting;
      });
      updateBars();
    }, { threshold: 0 });
    $$('[data-observe]').forEach(function (el) { observer.observe(el); });
  }
  updateBars();

  /* ------------------------------------------------------------------ */
  /* Print: open every answer so the FAQ prints in full.                 */
  /* ------------------------------------------------------------------ */

  window.addEventListener('beforeprint', function () {
    $$('.lp-faq details').forEach(function (d) { d.open = true; });
  });
})();
