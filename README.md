# Blood Finder India (demo)

A demo website to find blood at nearby blood banks in India, using the stock they report to the government's [e-RaktKosh](https://eraktkosh.mohfw.gov.in) portal.

> **Always call the blood bank.** Stock is what each blood bank last reported. It can be hours or days old, wrong or already used.
> This site is not run by, or connected to, the government. Do not rely on this site for real medical needs. In an emergency, contact your hospital or call 112.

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
npm run data:sync
```

`setup:env` creates a private `.env` file with random passwords. Never share or commit it.
`data:import` loads cities and PIN codes, and lists how many rows were skipped and why. Full details go to `data/import-report.csv`.
`data:sync` copies current blood banks and stock from e-RaktKosh. It usually takes about a minute. If some states fail, run it again later.

### 4. Start the website
```powershell
npm run build
npm start
```

Open <http://localhost:3000>. No login is needed to search.

Press `Ctrl+C` to stop. While changing the code, use `npm run dev` instead.

### 5. Create the authority login
The authority answers requests for every blood bank. **Until it exists, people cannot send requests, and results show only a phone number.**

```powershell
npm run staff authority you@example.com
```

The password is shown once. Log in at <http://localhost:3000/staff>. Run it again with the same email to get a new password.
This login can see patient names and phone numbers for all requests, so give it only to people you trust.

A blood bank can also have its own login, which sees only its own requests and stock:

```powershell
npm run staff find pune
npm run staff create ERK-1234 staff@example.com
```

Replace `ERK-1234` with an id from the first command.

### Next time
Open Docker Desktop, then run `npm run db:start` and `npm start`.

### After downloading a newer version
```powershell
npm install
npm run setup:env
npm run db:start
npm run db:migrate
npm run data:sync
npm run build
npm start
```
`setup:env` keeps your existing settings and adds any new ones.

## Accounts and email updates
- **Public:** login is switched off while the site is being built. Anyone with a request code can view and cancel that request. "My requests" remembers the codes on that device only. Set `REQUIRE_LOGIN=true` to make everyone log in first. Accounts need working email, because a code is sent to confirm the address.
- **Authority and staff:** a separate login at `/staff/login`. Accounts are made with `npm run staff authority` or `npm run staff create`. Public accounts do not work there, and staff accounts do not work on the public side.
- **Updates:** with an account, people get an email when a request is sent, accepted, declined, completed, released, cancelled or expired. A request made with an account can only be cancelled by that account.
- **Test inbox:** on this computer, emails go to <http://localhost:8025> and are not really delivered until you set up real email below.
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

**Set these before using `REQUIRE_LOGIN=true` online.** Without them nobody can create an account or reset a password.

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
6. If you want accounts, also add `REQUIRE_LOGIN=true` and the email settings from "Send real email" above.
7. Open **Deployments** and redeploy the latest one. It creates the tables, copies the data and builds the site.
8. Open the `https://` address Vercel gives you. "Use my location" works there on phones.

To create the authority and staff logins for the online site, make a file named `.env.hosted` in the project folder with one line, using the value from Vercel:
```
DATABASE_URL=postgresql://...
```
Then run `npm run staff:hosted authority you@example.com`.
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
- reading e-RaktKosh data, refreshing it, and what happens when it does not answer
- request expiry, cancelling, accepting, declining and completing
- the authority sees all requests, blood bank staff only their own
- two people requesting the last units at the same moment
- accounts, passwords and email codes (single use, expiry, guessing limits), and email updates
- request limits, staff history and erasing old patient details
- staff access, import cleaning, phone numbers and validation

## Settings
Change these in `.env`, then restart the website.

| Setting | Default | Meaning |
|---|---|---|
| `REQUIRE_LOGIN` | false | Make the public log in first |
| `LIVE_REFRESH_MINUTES` | 15 | Minutes before a state's stock is fetched again |
| `MAX_STOCK_AGE_DAYS` | 3 | Hide stock not updated by the blood bank for this many days |
| `LOCK_HOURS_EMERGENCY` | 2 | Hours an emergency request waits for an answer |
| `LOCK_HOURS_NORMAL` | 24 | Hours a normal request waits for an answer |
| `CALL_AFTER_MINUTES_EMERGENCY` | 5 | Minutes without an answer before an emergency request page says to call |
| `CALL_AFTER_MINUTES_NORMAL` | 60 | The same for a normal request |
| `MAX_UNITS_PER_REQUEST` | 10 | Most units in one request |
| `MAX_ACTIVE_LOCKS_PER_PHONE` | 3 | Most active reservations per phone number |
| `PATIENT_RETENTION_DAYS` | 30 | Days until patient details are erased after a reservation ends |
| `SEARCH_RADII_KM` | 25,50,100,250 | Search circles, before searching all of India |
| `PLACE_LOOKUP_ONLINE` | true | Ask OpenStreetMap about places missing from the directory |

## How it works
- **Live stock:** a search refreshes the states around it from e-RaktKosh if our copy is over 15 minutes old. It waits 8 seconds at most, then shows the last copy and says how old it is.
- **Requesting units:** a request keeps the units from other people on this site while it waits. The authority, or that blood bank's staff, accepts or declines it with a reason. e-RaktKosh has no way to reserve, so the authority must call the blood bank first and tick that they agreed.
- **Calling is the fallback:** people send a request first. If nobody answers in time, the request page tells them to call the blood bank or hospital. The phone number is always visible.
- **Staff changes:** the newer of a staff change here and the blood bank's report to e-RaktKosh is used.
- **Matching:** exact blood group first, then compatible groups. Red cell rules apply only to red cells and whole blood. Platelets, plasma and cryoprecipitate show the exact group only.
- **Available units:** units on hand minus active reservations. Expired reservations stop counting at once, so no background job is needed.
- **No double booking:** each reservation locks its stock row in a database transaction, then checks availability again.
- **Accepting:** stops the timer. Units stay held until the blood is handed over (which deducts them) or released.
- **Privacy:** the patient's name and phone are sent only when reserving, and only the authority and that blood bank's staff can see them. They are erased some time after the reservation ends (the check runs when people use the site). Place searches send OpenStreetMap only the place typed.

## Data
- **Blood banks and stock:** [e-RaktKosh](https://eraktkosh.mohfw.gov.in), Ministry of Health and Family Welfare, run by C-DAC. The site uses the same public search as the portal's own page. It is not a documented API, so it can change or stop without notice. Blood banks without a usable phone number are left out. Negative stock counts as none.
- **Cities and PIN codes:** `data/blood_banks.csv`, from an [April 2018 copy](https://github.com/atmajitg/bloodbanks) of the data.gov.in "Blood Bank Directory". Named officers' details were removed.

Missing or clearly wrong map positions are estimated from the same PIN code, city or district, and labelled "Approximate location". So are positions that several blood banks share, which are usually a city centre.

## Before any real use
This is a demo. Real use would need C-DAC's permission to use e-RaktKosh data (contact details are on the [portal](https://eraktkosh.mohfw.gov.in)), blood banks that agree to take reservations here, medical and legal review, and a privacy policy.

## Problems
| Message | Fix |
|---|---|
| `failed to connect to the docker API` | Open Docker Desktop and wait for it to start |
| `Can't reach database server` | Run `npm run db:start` |
| "Use my location" does nothing | Choose **Allow** when the browser asks. If it was blocked, click the icon beside the web address, allow **Location** and reload. On a phone, the site must be on `https://`. You can always tap the map or type a city |
| `port is already allocated` | Another program uses port 5433. Close it, or change 5433 in both `docker-compose.yml` and `.env` |
| `password authentication failed` | `.env` was recreated after the database. Restore the old `.env`. If you don't need the data, `docker compose down -v` **deletes the database**, then repeat step 3 |
