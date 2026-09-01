#!/usr/bin/env bash

# Shared helpers for the warm-standby preparation tools. This file deliberately
# does not load .env files: credentials must be supplied by the operator's
# environment or secret manager and must never be echoed by these scripts.

standby_repo_root() {
  cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd
}

standby_die() {
  printf 'standby: %s\n' "$*" >&2
  exit 2
}

standby_require_command() {
  command -v "$1" >/dev/null 2>&1 || standby_die "required command is unavailable: $1"
}

standby_require_env() {
  local name="$1"
  [ -n "${!name:-}" ] || standby_die "required environment variable is unset: $name"
}

standby_validate_identifier() {
  local name="$1" value="$2"
  [[ "$value" =~ ^[a-z_][a-z0-9_]*$ ]] \
    || standby_die "$name must be a lowercase PostgreSQL identifier"
}

standby_validate_schema_csv() {
  local value="$1"
  [[ "$value" =~ ^[a-z_][a-z0-9_]*(,[a-z_][a-z0-9_]*)*$ ]] \
    || standby_die "STANDBY_SCHEMA_INCLUDE must be a comma-separated list of lowercase schemas"
}

# Run psql without putting a credential-bearing URI in the process arguments.
# The requested prefix must provide ${PREFIX}_PGHOST, _PGUSER and _PGPASSWORD;
# port/database/sslmode have conservative defaults.
standby_psql() {
  local prefix="$1"
  shift

  local container_name="${prefix}_PSQL_CONTAINER"
  if [ -n "${!container_name:-}" ]; then
    [[ "${!container_name}" =~ ^[A-Za-z0-9_.-]+$ ]] \
      || standby_die "$container_name contains an unsafe container name"
    standby_require_command docker
    docker exec -i "${!container_name}" psql --no-psqlrc -X -v ON_ERROR_STOP=1 "$@"
    return
  fi

  local host_name="${prefix}_PGHOST"
  local port_name="${prefix}_PGPORT"
  local database_name="${prefix}_PGDATABASE"
  local user_name="${prefix}_PGUSER"
  local password_name="${prefix}_PGPASSWORD"
  local sslmode_name="${prefix}_PGSSLMODE"
  local connect_timeout_name="${prefix}_PGCONNECT_TIMEOUT"

  standby_require_env "$host_name"
  standby_require_env "$user_name"
  standby_require_env "$password_name"

  local psql_bin="${STANDBY_PSQL_BIN:-psql}"
  standby_require_command "$psql_bin"

  PGHOST="${!host_name}" \
  PGPORT="${!port_name:-5432}" \
  PGDATABASE="${!database_name:-postgres}" \
  PGUSER="${!user_name}" \
  PGPASSWORD="${!password_name}" \
  PGSSLMODE="${!sslmode_name:-require}" \
  PGCONNECT_TIMEOUT="${!connect_timeout_name:-8}" \
    "$psql_bin" --no-psqlrc -X -v ON_ERROR_STOP=1 "$@"
}

standby_output_mode() {
  case "${1:-}" in
    --json) printf 'json\n' ;;
    ''|--human) printf 'human\n' ;;
    *) standby_die "unsupported output option: $1" ;;
  esac
}
