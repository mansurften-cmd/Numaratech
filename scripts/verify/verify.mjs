/** The browser suite: every check, in about a minute and a half.
 *
 *    npm run build && npm run verify:serve &
 *    npm run verify
 *
 *  ONLY='print|start' npm run verify       show only the results that match
 *  VERIFY_BASE=https://… npm run verify    a deployed site instead of dist/
 *
 *  The forms are answered inside the test (see enquiry.mjs), so running it
 *  against the live site sends nothing. */
import './layout.mjs';
import './site.mjs';
import './enquiry.mjs';
import { run } from './lib.mjs';

await run();
