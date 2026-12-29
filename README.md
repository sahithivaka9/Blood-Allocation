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

Open <http://localhost:3000>. Press `Ctrl+C` to stop. While changing the code, use `npm run dev` instead.

### 5. Create a blood bank login
```powershell
npm run staff find pune
npm run staff create 1234 staff@example.com
```

Replace `1234` with an id from the first command. The password is shown once. Log in at <http://localhost:3000/staff>.
Run `create` again with the same email to get a new password.

### Next time
Open Docker Desktop, then run `npm run db:start` and `npm start`.

## Tests
```powershell
npm test
```

The database must be running. Tests use a separate database (`bloodbank_test`), so your data is safe. They cover:
- blood compatibility, for all 64 donor and patient pairs
- distance sorting and widening the search
- lock expiry, cancelling, confirming and completing
- two people requesting the last units at the same moment
- staff access, import cleaning, phone numbers and validation

## Settings
Change these in `.env`, then restart the website.

| Setting | Default | Meaning |
|---|---|---|
| `LOCK_HOURS_EMERGENCY` | 2 | Hours an emergency reservation is held |
| `LOCK_HOURS_NORMAL` | 24 | Hours a normal reservation is held |
| `MAX_UNITS_PER_REQUEST` | 10 | Most units in one request |
| `MAX_ACTIVE_LOCKS_PER_PHONE` | 3 | Most active reservations per phone number |
| `SEARCH_RADII_KM` | 25,50,100,250 | Search circles, before searching all of India |
| `PLACE_LOOKUP_ONLINE` | true | Ask OpenStreetMap about places missing from the directory |

## How it works
- **Matching:** exact blood group first, then compatible groups. Red cell rules apply only to red cells and whole blood. Platelets and plasma show the exact group only.
- **Available units:** units on hand minus active reservations. Expired reservations stop counting at once, so no background job is needed.
- **No double booking:** each reservation locks its stock row in a database transaction, then checks availability again.
- **Confirming:** stops the timer. Units stay held until staff complete the request (which deducts them) or release it.
- **Privacy:** the patient's name and phone are sent only when reserving, and only that blood bank's staff can see them. Place searches send OpenStreetMap only the place typed.

## Data
- `data/blood_banks.csv`: the data.gov.in "Blood Bank Directory", from an [April 2018 copy](https://github.com/atmajitg/bloodbanks). Named officers' details were removed.
- `data/sample_stock.csv`: invented by `data/prepare_data.py`.

Importing again updates blood banks and keeps current stock. To put stock back to the sample values, run `npm run data:import reset-stock`.
Missing or clearly wrong map positions are estimated from the same PIN code, city or district, and labelled "Approximate location".

## Before any real use
This is a demo. Real use would need live stock from blood banks, verified contact details, medical and legal review, a rule for deleting old patient details, HTTPS hosting, and rate limits shared between servers.
Browsers allow "Use my location" only on `localhost` or HTTPS.

## Problems
| Message | Fix |
|---|---|
| `failed to connect to the docker API` | Open Docker Desktop and wait for it to start |
| `Can't reach database server` | Run `npm run db:start` |
| `port is already allocated` | Another program uses port 5433. Close it, or change 5433 in both `docker-compose.yml` and `.env` |
| `password authentication failed` | `.env` was recreated after the database. Restore the old `.env`. If you don't need the data, `docker compose down -v` **deletes the database**, then repeat step 3 |
