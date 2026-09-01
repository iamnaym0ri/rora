# Development fallback

The standby may support isolated development when that use cannot affect
replication fidelity or production authority.

## Rules

- Never direct a production service to `rora-data` for a development test.
- Use a separate cloned database or schema; do not write into tables receiving
  logical replication.
- Use separate Storage buckets/prefixes and separate test identities.
- Do not reuse production service-role, replication, or S3 credentials in a
  developer shell.
- Keep production-like routing disabled. The runtime failover manifest remains
  the only source for an eventual controlled target change.
- Destroy or re-seed the isolated clone after testing; never merge its writes
  into managed production.

Before development use, record the clone/snapshot source and verify that
`scripts/standby/status-all.sh` still describes the actual standby rather than
the disposable development target.
