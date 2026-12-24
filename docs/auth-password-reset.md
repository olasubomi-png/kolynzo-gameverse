# Password reset (forgot password)

KOLYNZO uses Neon Auth (managed Better Auth) with email/password + Google
sign-in. Password recovery is the standard emailed-link flow — no custom
token storage, no extra email provider to configure.

## Flow

1. Sign-in page (`/auth/sign-in`) has a **Forgot password?** link.
2. `/auth/forgot-password` — user enters their email. The page calls
   `authClient.requestPasswordReset({ email, redirectTo })` with
   `redirectTo` = `<origin>/auth/reset-password`. The response shown is
   always neutral ("If an account exists for that email, we've sent a reset
   link…") so the page never reveals whether an email is registered.
3. Neon Auth emails a verification link. **Links expire after 1 hour.**
   Clicking it redirects to `/auth/reset-password?token=…`.
4. `/auth/reset-password` — new password + confirm (same minimum as
   sign-up: 8 characters), show/hide toggle. Submits
   `authClient.resetPassword({ token, newPassword })`. Success shows a
   sign-in button; missing/invalid/expired token shows a clear message
   with a link to request a fresh reset.
5. The token is never logged or stored by the app.

Google-only accounts have no KOLYNZO password — the forgot-password page
tells those users to use "Continue with Google" instead.

## Neon console checklist (Ola)

In the Neon console for the production project/branch:

- **Keep email sign-in enabled** (Auth settings). Password-reset emails are
  only sent while email/password sign-in is on.
- Recommended: enable **"Revoke sessions on password reset"**
  (Settings → Better Auth, or the Auth settings page depending on console
  version) so resetting a password signs out other devices. The reset page
  already tells users they may need to sign in again elsewhere.
- Make sure the production site URL/origin is allowed for auth redirects
  (the reset link redirects back to
  `https://kolynzo-gameverse.vercel.app/auth/reset-password`).

## How to test

Use your own email account (the one you sign in with):

1. Sign out, go to `/auth/sign-in`, click **Forgot password?**
2. Enter your email, submit — neutral confirmation appears.
3. Open the email from Neon Auth (check spam), click the link within
   1 hour.
4. Set a new password (8+ characters), confirm, submit.
5. Sign in with the new password. Old password should no longer work.
6. Also test: opening `/auth/reset-password` with no token shows the
   invalid/expired state with a link to request a new reset.
