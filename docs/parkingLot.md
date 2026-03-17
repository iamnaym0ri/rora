Yes this is straightforward. One small correction — you said "only the email is optional" but I think you meant only the email is **required** and everything else is optional. I'll write it that way.

Here's the Claude Code script:

---

**Implement a waitlist signup backend for Rora.**

**1. Create this table in Supabase:**

```sql
create table public.waitlist_signups (
  id bigserial primary key,
  email text not null unique,
  name text,
  instagram_handle text,
  reason text,
  source text default 'waitlist',
  created_at timestamptz default now()
);
```

Enable RLS on the table. Allow inserts from anon but no reads — the table should be write-only from the public side:

```sql
alter table public.waitlist_signups enable row level security;

create policy "allow public insert"
on public.waitlist_signups
for insert
to anon
with check (true);
```

**2. Create a public endpoint on the main app:**

```
POST /waitlist
Auth: none (public)
Rate limit: 3 requests per IP per hour
```

Request body:
```json
{
  "email": "string, required",
  "name": "string, optional",
  "instagram_handle": "string, optional",
  "reason": "string, optional"
}
```

**3. Email validation logic (no verification code needed):**

Validate the email server-side using a strict regex plus these additional checks:
- Must contain exactly one `@`
- Domain part must contain at least one `.`
- No spaces anywhere
- No consecutive dots
- TLD must be at least 2 characters
- Reject known disposable email domains — maintain a short blocklist of the most common ones: `mailinator.com`, `guerrillamail.com`, `tempmail.com`, `throwaway.email`, `sharklasers.com`, `10minutemail.com`

Do not use any third-party email validation service. Server-side regex plus the disposable domain blocklist is sufficient for a waitlist.

**4. Endpoint behavior:**

- Validate email format — return `400 { error: "Invalid email address" }` if it fails
- Check disposable domain — return `400 { error: "Please use a permanent email address" }` if matched
- Normalize email to lowercase before insert
- On duplicate email — return `200 { already_registered: true }` not a 409. Don't tell the user their email already exists — just silently succeed so you don't leak who's signed up.
- On success — return `201 { success: true }`
- Strip and trim all string inputs before storing
- `instagram_handle`: if provided, strip a leading `@` so storage is consistent

**5. No confirmation email needed for now.** Just store and return success.

---

That's the entire backend. Once Claude Code ships it you give the frontend agent the endpoint `POST /waitlist` with that request/response shape and they build the landing page against it. The DNS side is just pointing your domain to wherever your frontend is hosted — if it's a separate static page you can point it straight at a Vercel/Netlify deploy, or if you want it served from your existing backend just mount it as a static route.