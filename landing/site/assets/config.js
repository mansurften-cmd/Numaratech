/* NUMARATECH landing page — settings.
 *
 * This is the only file to edit for bookings and tracking. Leave a value as ''
 * to switch that feature off; the page works without any of them.
 *
 * The form endpoint is not here: it is the action="…" on the form in
 * index.html, so the form also works without JavaScript. See README.md.
 *
 * After editing, bump ?v=1 to ?v=2 on config.js in index.html so returning
 * visitors get the new file.
 */
window.NT_CONFIG = {
  /* Calendly event link, e.g. 'https://calendly.com/numaratech/30min'.
     Empty: "Book a call" opens WhatsApp with a booking message instead. */
  calendlyUrl: '',

  /* Google Analytics 4 measurement ID, e.g. 'G-ABC123DEF4'. */
  ga4Id: '',

  /* Google Ads tag ID, e.g. 'AW-123456789', and the conversion labels from
     Google Ads (Goals > Conversions > each action > Tag setup). A label is
     the part after the slash in send_to: 'AW-123456789/AbCdEf123'. */
  adsId: '',
  adsLabels: {
    lead: '',      // checklist form submitted
    whatsapp: '',  // any WhatsApp button
    booking: '',   // any "Book a call" button
    phone: ''      // the "Call" link in the footer
  }
};
