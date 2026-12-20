# Closed-test sign-up (`/test/`)

Visitors leave their Play Store email on <https://nkosiphendulejwara.tech/test/>.
`assets/js/tester-signup.js` posts it to a Google Apps Script web app, which adds a row
to a Google Sheet. You download the Sheet's **Export** tab as CSV and upload it to the
closed-testing email list in Play Console.

```
/test/ form ──POST (text/plain JSON)──▶ Apps Script web app ──▶ Google Sheet ──CSV──▶ Play Console
```

Nothing here is secret. The web app URL ends up in `config.js`, which is public. Anyone
could post to it, which is why the script checks the input and limits the rate.

## 1. Make the Sheet

1. Create a Google Sheet, for example "Opti Gainz closed testers".
2. Rename the first tab to **Signups** and put these headers in row 1:

   | A | B | C | D | E | F |
   |---|---|---|---|---|---|
   | Signed up | Email | Name | App | Consent recorded at | Added |

3. Add a second tab named **Export**. In cell `A1` put:

   ```
   =SORT(UNIQUE(FILTER(Signups!B2:B, Signups!B2:B<>"")))
   ```

   This gives one email per row with no header, which is the format Play Console accepts.
   It lists every tester, so uploading it again later is harmless.

## 2. Add the script

In the Sheet: **Extensions → Apps Script**. Replace `Code.gs` with:

```js
// Closed-test sign-ups from nkosiphendulejwara.tech/test/
const SHEET_NAME = 'Signups';
const NOTIFY = true;         // email yourself on each new sign-up
const MAX_PER_10_MIN = 30;   // global rate limit, against spam floods

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    let d;
    try { d = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, error: 'bad_request' }); }

    const email = String(d.email || '').trim().toLowerCase();
    if (email.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(email)) {
      return out({ ok: false, error: 'invalid_email' });
    }
    if (d.popia_consent !== 'Yes') return out({ ok: false, error: 'no_consent' });

    const cache = CacheService.getScriptCache();
    const count = Number(cache.get('signups') || 0);
    if (count >= MAX_PER_10_MIN) return out({ ok: false, error: 'busy' });
    cache.put('signups', String(count + 1), 600);

    const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
    const last = sheet.getLastRow();
    const existing = last > 1 ? sheet.getRange(2, 2, last - 1, 1).getValues().flat() : [];
    if (existing.indexOf(email) !== -1) return out({ ok: true, duplicate: true });

    sheet.appendRow([new Date(), email, clean(d.name, 120), clean(d.app, 40), clean(d.consent_recorded_at, 40), false]);
    sheet.getRange(sheet.getLastRow(), 6).insertCheckboxes();

    if (NOTIFY) {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
        'New closed tester: ' + email,
        email + ' signed up for the ' + (d.app || 'app') + ' closed test.\n\n' +
        SpreadsheetApp.getActive().getUrl());
    }
    return out({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// Stops "=..." from running as a formula and trims length.
function clean(v, max) {
  let s = String(v || '').trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
```

## 3. Deploy it

1. **Deploy → New deployment → Select type: Web app**.
2. **Execute as: Me**. **Who has access: Anyone**. ("Anyone" is needed because visitors aren't signed in.)
3. Click **Deploy** and approve the permissions. Google warns that the app isn't verified because it's your own script. Choose **Advanced → Go to (project)**.
4. Copy the **Web app URL**. It ends in `/exec`.
5. Put it in `assets/js/config.js` as `testerSignupUrl` and push to `master`.

After you change the script, use **Deploy → Manage deployments → Edit → Version: New version**.
That keeps the same URL. A *new deployment* gives a new URL.

Test it: open `/test/`, sign up with your own email, and check that a row appears.
If you sign up again with the same email, the page says "already on the list".

## 4. Add testers in Play Console

1. In the Sheet, open **Export**, then **File → Download → Comma-separated values (.csv)**.
2. In Play Console: **Test and release → Testing → Closed testing → (your track) → Testers**.
3. Under the email list, choose **Upload CSV file** (or create the list the first time), then save.
4. Tick **Added** in the Sheet for those people and email them the opt-in link:
   <https://play.google.com/apps/testing/tech.nkosiphendulejwara.optigainztrack>

Testers must use the Google account that's signed in to the Play Store on their phone.
Google needs at least 12 testers opted in for 14 days in a row before you can apply for production.

## Privacy (POPIA)

- The form has its own required consent box. Each row stores `Consent recorded at`.
- Google (Sheets, Apps Script) is listed in the website privacy notice at `/privacy-policy/#website-privacy`.
- If someone asks to be removed, delete their row and take them off the Play Console list.
- Once the app reaches production and the test ends, delete the Sheet rows (the notice promises 24 months at most).
