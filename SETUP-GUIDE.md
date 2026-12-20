# The Ledger - Complete Setup Guide (for beginners)

This guide takes you from **zero** to a working expense tracker on your phone and computer.
You do not need to know how to code. Follow the steps in order and tick them off.

**Total time:** about 30-40 minutes. **Total cost:** Rs. 0.

---

## What you are building

```
 Your phone  ─┐
              ├──►  GitHub Pages (hosts the website, free)  ──►  Supabase (stores your data, free)
 Your laptop ─┘
```

- **GitHub Pages** shows the website. It is public, but it contains **no data**, only the app.
- **Supabase** is your private database. Your data is locked behind your email + password.
- Phone and laptop talk to the same database, so everything stays in sync.

> **Try it first (optional, 1 minute):** double-click `index.html` in this folder. It opens in **Demo mode**:
> the app works, but data stays in that one browser. A nice way to see what you're about to set up.

### Checklist

- [ ] Part 1 - Make a Supabase account and project
- [ ] Part 2 - Create the database tables
- [ ] Part 3 - Get your two keys and put them in the app
- [ ] Part 4 - Put the app on GitHub and publish it
- [ ] Part 5 - Tell Supabase your website address
- [ ] Part 6 - Create your account and start using it
- [ ] Part 7 - Install on your phone
- [ ] Part 8 - Lock it down (important)

---

## Part 1 - Create a Supabase project

1. Go to **https://supabase.com** and click **Start your project**.
2. Click **Sign in with GitHub** (easiest). If you don't have a GitHub account yet, create one first at **https://github.com/signup** - you need it in Part 4 anyway.
3. On the dashboard click **New project**.
   - If it asks you to create an **Organization** first: type any name (e.g. "Personal"), choose **Free**, continue.
4. Fill in the form:
   - **Name:** `ledger`
   - **Database Password:** click **Generate a password** and **save it in a notes app / password manager**. You will rarely need it, but you can't view it again.
   - **Region:** the closest to you (for India: **South Asia (Mumbai)**).
   - **Plan:** Free.
5. Click **Create new project**. Wait 1-2 minutes until "Setting up your project" disappears.

---

## Part 2 - Create the database tables

A one-time copy-paste.

1. In the **left sidebar**, click **SQL Editor** (icon looks like `>_`).
2. Click **New query** (or "+ New SQL snippet").
3. On your computer open `supabase/schema.sql` from this project folder with Notepad (right-click → Open with → Notepad).
4. Press **Ctrl + A** (select all), then **Ctrl + C** (copy).
5. Back in Supabase, click in the big empty editor and press **Ctrl + V** (paste).
6. Click the green **Run** button (bottom right) or press **Ctrl + Enter**.
7. At the bottom you should see: **Success. No rows returned.**

> A red error? See [Troubleshooting](#troubleshooting). Running the file twice is safe.

**Check:** left sidebar → **Table Editor**. You should see `accounts`, `categories`, `goals`, `loans`, `recurring`, `settings`, `transactions`.

---

## Part 3 - Put your two keys into the app

1. In Supabase click the **gear icon (Project Settings)** at the bottom of the left sidebar.
2. Click **API** (or **Data API** / **API Keys** - the name varies by version).
3. You need two things:
   - **Project URL** - looks like `https://abcdefghijklm.supabase.co`
   - **anon public key** (sometimes called **Publishable key**) - a very long text starting with `eyJ...` (or `sb_publishable_...`)

   > **NEVER use the `service_role` / `secret` key.** Only `anon` / `publishable`. The anon key is *designed* to be public; your data is protected by your login and the security rules from Part 2.
4. On your computer open `js/config.js` with Notepad.
5. Paste the values between the quotes:

   ```js
   window.LEDGER_CONFIG = {
     SUPABASE_URL: 'https://abcdefghijklm.supabase.co',
     SUPABASE_ANON_KEY: 'eyJhbGciOi...your very long key...'
   };
   ```
6. **File → Save**.

---

## Part 4 - Publish the website on GitHub Pages

### 4a. Create a repository (a folder on GitHub)

1. Go to **https://github.com/new**.
2. **Repository name:** `ledger` (it becomes part of your web address).
3. Choose **Public**.
   > GitHub Pages is free only for public repositories on a free account. This is safe: the repo contains only the app, never your data.
4. Leave the rest. Click **Create repository**.

### 4b. Upload the files (no command line needed)

1. On the new empty repository page click the link **uploading an existing file**.
2. Open this project folder in File Explorer. Select **everything inside it** (Ctrl + A): `index.html`, `manifest.json`, `sw.js`, and the folders `css`, `js`, `icons`, `supabase`, `tests`.
3. **Drag them all** onto the GitHub page. Folders upload with their contents.
   > `index.html` must be at the **top level** of the repo, not inside another folder.
4. Wait until all files are listed, scroll down, click the green **Commit changes**.

### 4c. Turn on GitHub Pages

1. In your repository click the **Settings** tab (top).
2. In the left sidebar click **Pages**.
3. Under **Build and deployment → Source** choose **Deploy from a branch**.
4. Under **Branch** select **main** and folder **/ (root)**, then **Save**.
5. Wait 1-2 minutes and refresh. A box appears: **"Your site is live at `https://YOURNAME.github.io/ledger/`"**.

**Write this address down.** That is your app. Open it - you should see the **Sign in** screen (not "Demo mode").

---

## Part 5 - Tell Supabase your website address

1. In Supabase: left sidebar → **Authentication** → **URL Configuration**.
2. **Site URL:** paste your GitHub Pages address, e.g. `https://yourname.github.io/ledger/`
3. Under **Redirect URLs** click **Add URL**, paste the same address.
4. Click **Save**.

### Optional but recommended: skip the confirmation email

By default Supabase emails you a link to click before you can log in, and the free tier limits those emails. For a personal app it's simplest to turn it off:

1. **Authentication** → **Sign In / Providers** (or **Providers**) → **Email**.
2. Switch **Confirm email** **off**. **Save**.

---

## Part 6 - Create your account and start

1. Open your site address.
2. Type your **email** and a **password** (6+ characters).
3. Click **Create account**.
   - If you left "Confirm email" on, click the link in the email from Supabase, come back, press **Sign in**.
4. You're in. The app has created categories (Food, Rent, Salary, SIP...) and a **Cash** account for you.

### Your first 10 minutes - do these in order

1. **Accounts tab → + Card**: add each credit card.
   - **Name:** e.g. "HDFC Credit Card"
   - **Credit limit:** from your card
   - **Statement day:** the day your bill is generated each month (printed on your statement, e.g. 15)
   - **Payment due day:** the last day to pay (e.g. 5)
   - **Amount already owed:** what you owe on it right now (0 if fresh)
2. **Accounts tab → + Account**: add your **bank account** with its **current balance**, and a **UPI/wallet** if you use one. Edit **Cash** to set the cash you hold.
3. **Plan tab → Monthly targets:** enter your **monthly spending limit**, **expected salary**, and **invest per month**. Save.
4. **Plan tab → Recurring entries → + Add:** add your **salary** (day it arrives), **rent**, **SIPs**, **subscriptions**. They add themselves every month.
5. **Plan tab → Category budgets:** set budgets for categories you want to watch (Food, Shopping...).
6. Tap **+ Add entry** and log your first expense.

### How the credit-card tracking works

- Log an expense with **Paid from** set to the card: the card's **outstanding** goes up.
- **Current cycle** = spending since the last statement date. Spend *after* the statement day goes into the *next* bill.
- To pay the bill use **Accounts → Pay bill** (or **Add entry → Pay card**): choose the bank account you paid from. This is a **transfer**, so it is **not counted as spending twice**.
- When a bill is due within 10 days, a **Pinned Reminder** appears on the Log screen (red when 2 days or fewer, or overdue).

### Daily use tips

| I want to... | Do this |
|---|---|
| Add an expense fast | Tap **+**, type amount, pick category, **Save** |
| Add many in a row | Use **Save & add another** |
| Add the chai I buy every day | Add it once, tap **★ Favourite** - it becomes a one-tap button on the Log screen |
| Repeat my last entry | **Repeat last** (top right on desktop; button on the Log screen on phone) |
| Split a bill with a friend | In the form, type their name and what they owe. Only *your* share counts as spending. Settle in **Plan → Friends owe you** |
| Fix a mistake | Tap the entry to edit. Deleting offers **Undo** for 7 seconds |
| See the month-end report | **Analysis** tab. **Print receipt** gives a printable summary |
| Import old data | **Settings → Import CSV** (bank statements work: Date, Description, Debit/Credit or Amount) |
| Back up | **Settings → Backup (JSON)** and **Export CSV** |

---

## Part 7 - Install on your phone

**Android (Chrome):** open your site → **⋮** menu → **Install app** (or **Add to Home screen**).

**iPhone (Safari only):** open your site → **Share** button → **Add to Home Screen** → **Add**.

It now opens like a normal app and **works offline**: entries are saved on the phone and sent to Supabase when you're back online (the top bar shows "N waiting to sync").

---

## Part 8 - Lock it down (important)

Your site address is public, so anyone could open it and try to sign up. They would only see their own empty data (yours is protected), but close the door once your account exists:

1. Supabase → **Authentication** → **Sign In / Providers** → **Email**.
2. Turn **off** "Allow new users to sign up" (older versions: "Enable sign ups"). Save.

> If you ever need a second account, turn it back on temporarily.

Also consider **Settings → App lock → Set PIN** on your phone.

**Free-tier note:** Supabase pauses free projects after **1 week of no activity**. Opening the app now and then prevents this. If it pauses, click **Restore project** in the Supabase dashboard - nothing is lost.

---

## Updating the app later

If I give you new files: GitHub repo → **Add file → Upload files** → drag the changed files (same names overwrite) → **Commit changes**. After a minute reload the app (on a phone, close and reopen it).

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Site shows **"Demo mode"** | `js/config.js` has empty keys. Fill them (Part 3), re-upload that file to GitHub, wait a minute, hard-refresh (**Ctrl + Shift + R**). |
| **404 Page not found** on GitHub | Pages isn't on (Part 4c) or `index.html` isn't at the repo's top level. Wait 2 minutes after enabling. |
| SQL Editor shows a red error | Make sure you copied the **whole** file, then re-run. |
| "Invalid login credentials" | Wrong password, or the confirmation email link wasn't clicked. Use **Forgot password?** |
| "Email rate limit exceeded" | Turn **Confirm email** off (Part 5) and wait an hour. |
| **"Sync problem"** / "Could not save one change" | Usually the SQL didn't fully run. Re-run `schema.sql`. |
| Phone and laptop differ | Settings → **Sync now**. Both should say **Synced** at the top. |
| Forgot my PIN | On the lock screen click **Forgot PIN? Sign out**, then sign in again. |
| Receipt photo "not saved" | You're offline, or the storage part of `schema.sql` didn't run. Re-run it. |
| GitHub changed but site looks old | Hard-refresh (**Ctrl + Shift + R**); on a phone fully close and reopen the app. |

---

## How your data is protected (plain English)

- Every table has **Row Level Security**: the database refuses to show anyone's rows to anyone but their owner.
- The key in `config.js` cannot bypass that, which is why it's safe on a public site.
- Receipt photos live in a **private** storage folder named with your user id.
- The PIN screen is a convenience lock on the device; your real protection is your login.
- Passwords are handled by Supabase, never stored by this app.

---

## What's in each file

| File | What it is |
|---|---|
| `index.html` | The page |
| `css/style.css` | All the looks (paper + night themes, phone + desktop) |
| `js/config.js` | **Your two Supabase keys go here** |
| `js/core.js` | Brains: sync, offline queue, card cycles, budgets, insights, charts |
| `js/ui.js` | Pop-ups and the Add/Edit entry form |
| `js/views.js` | Log and Analysis screens |
| `js/views2.js` | Accounts and Plan screens |
| `js/app.js` | Login, PIN lock, Settings, import/export |
| `supabase/schema.sql` | Database setup (Part 2) |
| `manifest.json`, `sw.js`, `icons/` | Make it installable and usable offline |
| `tests/` | Automated self-checks (you can ignore or delete this folder) |
