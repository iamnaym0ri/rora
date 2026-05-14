# Rora Vault Scripts

Refreshes the generated mechanical layer from the current Rora monorepo and live Supabase/Postgres metadata.

## Install

```bash
cd "99 Scripts" && npm install
```

The script can also use the already-installed backend `pg` dependency when run from this repo.

## Run

```bash
node refresh-mechanical-layer.mjs
```

## Dry Run

```bash
node refresh-mechanical-layer.mjs --dry-run
```

## What It Does

- Reads the Rora monorepo from `RORA_ROOT`, or the parent of the vault by default.
- Writes only to `00 Generated/`.
- Regenerates monorepo, block, live database, route, recipe, migration, component, Verse instance, and TODO/FIXME notes.
- Uses `backend-logic/.env` database credentials for live schema truth.

## What It Does Not Do

- It does not edit editorial folders.
- It does not modify Rora application code.
- It does not preserve manual edits inside `00 Generated/`.

## Troubleshooting

- If `DATABASE_URL` is missing, check `backend-logic/.env`.
- If `pg` cannot be loaded, run `npm install` in this folder or `backend-logic/`.
- If the database connection fails, confirm the live Supabase pooler is reachable from the current machine.
