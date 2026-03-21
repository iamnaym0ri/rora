# Redis Setup for Rate Limiting

## Why Redis is required for production

Rora's rate limiting uses Redis as a shared store so that limits are
enforced consistently across all server instances. Without Redis,
each server process maintains its own independent counters — a user
can bypass rate limits by hitting different instances.

## Current behavior without Redis

Rate limiting falls back to an in-memory store with a warning logged
at startup. This is acceptable for single-instance deployments and
development. It is not suitable for horizontally scaled production.

## Setup

1. Provision a Redis instance:
   - Railway: add a Redis plugin to your project
   - Render: add a Redis service
   - Upstash: serverless Redis, good for low-traffic starts
   - Self-hosted: Redis 7.x on any VPS

2. Set the environment variable:
   REDIS_URL=redis://your-redis-host:6379

3. Restart the backend server. The startup log will confirm
   Redis is connected:
   {"level":"info","context":"rateLimit","message":"Rate limiting using Redis store"}

## Recommended timing

Set up Redis before your first marketing push or before running
more than one server instance. It is not required for single-instance
deployments during early testing.
