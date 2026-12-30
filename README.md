# Blood Finder India (demo)

A demo website to find nearby blood banks in India and reserve blood.

> **Stock is invented sample data.** Blood bank details come from a 2018 government directory and may be out of date.
> Do not rely on this site for real medical needs. In an emergency, contact your hospital or call 112.

## Setup on Windows

### 1. Install these once
- [Node.js](https://nodejs.org) 22.18 or newer (LTS version)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), which runs the database
- [Git](https://git-scm.com/download/win)

Open Docker Desktop and wait until it says it is running.

### 2. Download the project
Open PowerShell and run these one at a time:

```powershell
git clone https://github.com/sahithivaka9/Blood-Allocation
cd Blood-Allocation
npm install
```

If PowerShell says that running scripts is disabled, type `npm.cmd` instead of `npm`.

### 3. Set up the database
```powershell
npm run setup:env
npm run db:start
npm run db:migrate
npm run data:import
```

`setup:env` creates a private `.env` file with random passwords. Never share or commit it.
`data:import` lists how many rows were skipped and why. Full details go to `data/import-report.csv`.

### 4. Start the website
```powershell
npm run build
npm start
```

Open <http://localhost:3000> and choose **Create an account**. Emails sent by the site on this computer, including the account code, appear in a test inbox at <http://localhost:8025>. They are not really delivered.

Press `Ctrl+C` to stop. While changing the code, use `npm run dev` instead.

### 5. Create a blood bank login
```powershell
npm run staff find pune
npm run staff create 1234 staff@example.com
```

Replace `1234` with an id from the first command. The password is shown once. Log in at <http://localhost:3000/staff>.
Run `create` again with the same email to get a new password.

### Next time
Open Docker Desktop, then run `npm run db:start` and `npm start`.

### After downloading a newer version
```powershell
npm install
npm run setup:env
npm run db:start
npm run db:migrate
npm run build
npm start
```
`setup:env` keeps your existing settings and adds any new ones.

## Accounts and email updates
- **Public:** everyone must log in before searching or reserving. To create an account, enter an email, then the code sent to it and a password. "Forgot password" works the same way.
- **Staff:** a separate login at `/staff/login`. Accounts are made with `npm run staff create`. Public accounts do not work there, and staff accounts do not work on the public side.
- **Updates:** people get an email when a request is reserved, confirmed, completed, released, cancelled or expired. Only the person who reserved can cancel online.
- **Emergencies:** the login page shows a "Call 112" button that needs no account.
- **Expired requests:** units return to stock on time. The email about it goes out the next time anyone uses the site, so it can be late on a quiet site.

### Send real email
You need an SMTP account. For a small demo, Gmail works: turn on 2-Step Verification, then create an [app password](https://support.google.com/accounts/answer/185833). Set these in `.env`, or in Vercel for the online site:

| Setting | Gmail example |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | your Gmail address |
| `SMTP_PASSWORD` | the app password, not your normal password |
| `EMAIL_FROM` | `Blood Finder <your Gmail address>` |
| `APP_URL` | the site's address, such as `https://your-site.vercel.app` |

Then check it with a real address and restart the site:

```powershell
npm run email:test you@gmail.com
```

**The online site needs these settings.** Without them nobody can create an account or reset a password.

Text messages are not included. In India they need a paid SMS provider and DLT sender registration.

## Put it online (Vercel and Neon)
Both have free plans. Vercel's free plan is for personal, non-commercial use only.

1. Sign in at [vercel.com](https://vercel.com) with the GitHub account that owns this repository.
2. Choose **Add New > Project** and import **Blood-Allocation**. Before deploying, open **Environment Variables** and add `SESSION_SECRET`. To make a value, run this in PowerShell and copy the result:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Press **Deploy**. This first try fails because there is no database yet. That is expected.
4. In the project, open **Storage**, create a **Neon** Postgres database and connect it to the project. Choose the **Singapore** region if offered. If you choose another, change `regions` in `vercel.json` to the [Vercel region](https://vercel.com/docs/regions) nearest to it.
5. In **Settings > Environment Variables**, check that `DATABASE_URL` and `DATABASE_URL_UNPOOLED` are there. If the second is missing, add it with Neon's direct (unpooled) connection string.
6. Also add the email settings from "Send real email" above. Accounts do not work without them.
7. Open **Deployments** and redeploy the latest one. It creates the tables, imports the data and builds the site.
8. Open the `https://` address Vercel gives you. "Use my location" works there on phones.

To create staff logins for the online site, make a file named `.env.hosted` in the project folder with one line, using the value from Vercel:
```
DATABASE_URL=postgresql://...
```
Then run `npm run staff:hosted find pune` and `npm run staff:hosted create 1234 staff@example.com`.
Never share or commit this file. Git already ignores it.

After that, every push to `main` updates the site. Stock and reservations are kept.

## Use it on a phone
Open the `https://` address. To add it to the home screen:
- **Android (Chrome):** menu > **Add to Home screen**
- **iPhone (Safari):** Share > **Add to Home Screen**

It still needs an internet connection.

## Tests
```powershell
npm test
```

The database must be running. Tests use a separate database (`bloodbank_test`), so your data is safe. They cover:
- blood compatibility, for all 64 donor and patient pairs
- distance sorting and widening the search
- lock expiry, cancelling, confirming and completing
- two people requesting the last units at the same moment
- accounts, passwords and email codes (single use, expiry, guessing limits), and email updates
- request limits, staff history and erasing old patient details
- staff access, import cleaning, phone numbers and validation

## Settings
Change these in `.env`, then restart the website.

| Setting | Default | Meaning |
|---|---|---|
| `LOCK_HOURS_EMERGENCY` | 2 | Hours an emergency reservation is held |
| `LOCK_HOURS_NORMAL` | 24 | Hours a normal reservation is held |
| `MAX_UNITS_PER_REQUEST` | 10 | Most units in one request |
| `MAX_ACTIVE_LOCKS_PER_PHONE` | 3 | Most active reservations per phone number |
| `PATIENT_RETENTION_DAYS` | 30 | Days until patient details are erased after a reservation ends |
| `SEARCH_RADII_KM` | 25,50,100,250 | Search circles, before searching all of India |
| `PLACE_LOOKUP_ONLINE` | true | Ask OpenStreetMap about places missing from the directory |

## How it works
- **Matching:** exact blood group first, then compatible groups. Red cell rules apply only to red cells and whole blood. Platelets and plasma show the exact group only.
- **Available units:** units on hand minus active reservations. Expired reservations stop counting at once, so no background job is needed.
- **No double booking:** each reservation locks its stock row in a database transaction, then checks availability again.
- **Confirming:** stops the timer. Units stay held until staff complete the request (which deducts them) or release it.
- **Privacy:** the patient's name and phone are sent only when reserving, and only that blood bank's staff can see them. They are erased some time after the reservation ends (the check runs when people use the site). Place searches send OpenStreetMap only the place typed.

## Data
- `data/blood_banks.csv`: the data.gov.in "Blood Bank Directory", from an [April 2018 copy](https://github.com/atmajitg/bloodbanks). Named officers' details were removed.
- `data/sample_stock.csv`: invented by `data/prepare_data.py`.

Importing again updates blood banks and keeps current stock. To put stock back to the sample values, run `npm run data:import reset-stock`.
Missing or clearly wrong map positions are estimated from the same PIN code, city or district, and labelled "Approximate location".

## Before any real use
This is a demo. Real use would need live stock from blood banks, verified contact details, medical and legal review, and a privacy policy.

## Problems
| Message | Fix |
|---|---|
| `failed to connect to the docker API` | Open Docker Desktop and wait for it to start |
| `Can't reach database server` | Run `npm run db:start` |
| "Use my location" does nothing | Choose **Allow** when the browser asks. If it was blocked, click the icon beside the web address, allow **Location** and reload. On a phone, the site must be on `https://`. You can always tap the map or type a city |
| `port is already allocated` | Another program uses port 5433. Close it, or change 5433 in both `docker-compose.yml` and `.env` |
| `password authentication failed` | `.env` was recreated after the database. Restore the old `.env`. If you don't need the data, `docker compose down -v` **deletes the database**, then repeat step 3 |
