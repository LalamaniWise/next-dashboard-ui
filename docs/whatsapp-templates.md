# WhatsApp alerts: setup

The app sends WhatsApp alerts through Meta's **WhatsApp Cloud API**. Meta only
lets a business start a chat with a **message template** it has approved, and
only to people who opted in. In the app, parents and learners switch WhatsApp
on under **Settings → Notifications**. Until they do, or until WhatsApp is set
up, the same alerts go by email and phone notification.

## 1. Get the keys

1. Create a Meta Business account and an app with the **WhatsApp** product at
   <https://developers.facebook.com/apps>.
2. Add and verify the school's WhatsApp number. It must not be in use on the
   normal WhatsApp app.
3. Create a **System User** with a permanent access token that has
   `whatsapp_business_messaging`.
4. In Vercel → Settings → Environment Variables, add:
   - `WHATSAPP_TOKEN`: the permanent token
   - `WHATSAPP_PHONE_ID`: the *Phone number ID* (not the number itself)
   - `WHATSAPP_LANG`: optional, `en` by default (the templates' language)

## 2. Create these templates

Create each one in WhatsApp Manager → Message templates, category **Utility**,
language **English**, with exactly these names and numbered variables. You can
change the wording, but keep the variables in the same order.

### `cms_daily_update`
> Hi {{1}}, here's today's update for {{2}} from Capital Mathematics Studies: {{3}}

Example: `Thandi` · `Lerato` · `Test marks: Pythagoras: 18/20 (90%). Missed: Mathematics on 5 Jan.`

### `cms_fee_due`
> Hi {{1}}, a reminder that {{2}} is due for {{3}} on {{4}}. Statements and banking details are under Fees in the CMS app.

Example: `Thandi` · `R 450,00` · `Lerato` · `7 Jan`

### `cms_subscription_ending`
> Hi {{1}}, {{2}}'s CMS subscription for {{3}} ends on {{4}}. Renew in the app under Subscribe to keep the videos, study material and tests open.

Example: `Thandi` · `Lerato` · `Mathematics, Physical Sciences` · `20 Jan`

### `cms_subscription_renewed`
> Hi {{1}}, {{2}}'s CMS subscription was renewed: {{3}} charged, open until {{4}}. Thank you!

Example: `Thandi` · `Lerato` · `R 50,00` · `19 Feb`

## 3. Phone notifications and the daily job

- Phone notifications: run `npx web-push generate-vapid-keys`, then add
  `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in Vercel.
- The daily job runs at 06:00 South African time (see `vercel.json`). Add a
  long random `CRON_SECRET` in Vercel so only Vercel can run it.
