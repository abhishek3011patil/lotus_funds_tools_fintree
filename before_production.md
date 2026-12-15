# Before production

- [ ] Enable Super Admin authenticator MFA before production use. Set `SUPER_ADMIN_MFA_ENABLED=true` in `deploy/.env` and recreate the app container. Keep the existing `SUPER_ADMIN_MFA_KEY` stable and private.
- [ ] Sign in as Super Admin, complete authenticator enrollment if needed, and verify that a fresh login requires a code. Password-only Super Admin sessions will be rejected after MFA is enabled.
- [ ] Verify the application health endpoint and review the authentication audit log.

MFA is required by default. Setting `SUPER_ADMIN_MFA_ENABLED=false` temporarily permits password-only Super Admin login and increases the risk of account takeover. Remove the override when setup is complete. Never commit `deploy/.env` or authentication secrets.
