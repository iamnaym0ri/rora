# OAuth Redirect Environment Variables (Main Auth V2)

Use absolute frontend URLs for all OAuth redirects. Relative paths can redirect users to the backend host instead of the SPA.

## Required

```env
OAUTH_REDIRECT_SUCCESS_URL=https://<frontend-domain>/app
OAUTH_REDIRECT_COMPLETE_URL=https://<frontend-domain>/register/complete
OAUTH_REDIRECT_ERROR_URL=https://<frontend-domain>/login
```

## Strongly Recommended

```env
FRONTEND_URL=https://<frontend-domain>
FRONTEND_ORIGIN=https://<frontend-domain>
VITE_BACKEND_URL=https://<backend-domain>
DISCORD_CALLBACK_URL=https://<backend-domain>/rora/main/auth/discord/callback
```

## Notes

- `Login/Register` OAuth buttons should start at `/rora/main/auth/<provider>/start`.
- `Settings -> Connected Accounts` should start at `/rora/main/auth/connect/<provider>/start`.
- The backend origin used by OAuth callback should be the same backend origin the frontend calls for `/rora/main/me`.
