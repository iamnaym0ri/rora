# Rora Vault Scripts

## refresh-mechanical-layer.mjs

Regenerates `00 Generated/` only. It is deterministic and idempotent.

Outputs:

- `_README.md`
- `monorepo-map.md`
- `frontend-component-map.md`
- `admin-portal-component-map.md`
- `backend-service-map.md`
- `worker-map.md`
- `route-map.md`
- `route-domain-map.md`
- `database-schema.md`
- `database-domain-map.md`
- `migration-log.md`
- `recipe-state.md`
- `verse-instances.md`
- `todos-and-fixmes.md`
- `block-registry.md`

Run:

```bash
node refresh-mechanical-layer.mjs
node refresh-mechanical-layer.mjs --dry-run
```

## v3-repair.mjs

Repairs/rebuilds the v3 Systems Atlas structure and canvases. It writes only inside `Rora Vault/`.
