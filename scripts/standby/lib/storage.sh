#!/usr/bin/env bash

# Configure two ephemeral rclone S3 remotes entirely from environment values.
# The variables are exported only to child processes and are never printed.
standby_configure_storage_remote() {
  local prefix="$1" alias="$2"
  local endpoint_name="${prefix}_STORAGE_ENDPOINT"
  local access_name="${prefix}_STORAGE_ACCESS_KEY_ID"
  local secret_name="${prefix}_STORAGE_SECRET_ACCESS_KEY"
  local region_name="${prefix}_STORAGE_REGION"
  local provider_name="${prefix}_STORAGE_PROVIDER"

  standby_require_env "$endpoint_name"
  standby_require_env "$access_name"
  standby_require_env "$secret_name"

  local upper_alias="${alias^^}"
  printf -v "RCLONE_CONFIG_${upper_alias}_TYPE" '%s' s3
  printf -v "RCLONE_CONFIG_${upper_alias}_PROVIDER" '%s' "${!provider_name:-Other}"
  printf -v "RCLONE_CONFIG_${upper_alias}_ACCESS_KEY_ID" '%s' "${!access_name}"
  printf -v "RCLONE_CONFIG_${upper_alias}_SECRET_ACCESS_KEY" '%s' "${!secret_name}"
  printf -v "RCLONE_CONFIG_${upper_alias}_ENDPOINT" '%s' "${!endpoint_name}"
  printf -v "RCLONE_CONFIG_${upper_alias}_REGION" '%s' "${!region_name:-auto}"
  printf -v "RCLONE_CONFIG_${upper_alias}_FORCE_PATH_STYLE" '%s' true
  export "RCLONE_CONFIG_${upper_alias}_TYPE"
  export "RCLONE_CONFIG_${upper_alias}_PROVIDER"
  export "RCLONE_CONFIG_${upper_alias}_ACCESS_KEY_ID"
  export "RCLONE_CONFIG_${upper_alias}_SECRET_ACCESS_KEY"
  export "RCLONE_CONFIG_${upper_alias}_ENDPOINT"
  export "RCLONE_CONFIG_${upper_alias}_REGION"
  export "RCLONE_CONFIG_${upper_alias}_FORCE_PATH_STYLE"
}
