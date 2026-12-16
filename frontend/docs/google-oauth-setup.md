# Google OAuth and first administrator setup

Fabrielle uses Better Auth's Google provider. Email and password sign-in are disabled. New OAuth users are always created as `CUSTOMER`; administrator roles are assigned separately in PostgreSQL.

## Environment variables

Set these on the server and keep the values out of source control:

```dotenv
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
BETTER_AUTH_SECRET=use-a-long-random-secret
ENABLE_INITIAL_SETUP=true
INITIAL_SETUP_EMAIL=saimtahir3211@gmail.com
```

`INITIAL_SETUP_EMAIL` is an additional safeguard: only that verified Google email may create the first account. The setup flow also requires the flag to be exactly `true`, a signed short-lived setup cookie, and zero rows in `users`. The application fails closed if any required setup configuration is missing.

Keep `ENABLE_INITIAL_SETUP=true` only until the Google account has been created. Then set it to `false` and redeploy/restart the application. The user-count check independently disables setup after an account exists. The normal `/login` page uses Google sign-in for existing accounts.

## Google Cloud OAuth client

1. In Google Cloud Console, configure the OAuth consent screen for the app and add the intended Google account as a test user while the app is in testing mode.
2. Create an OAuth client ID with application type **Web application**.
3. Add the local origin `http://localhost:3000` to **Authorized JavaScript origins** for local development. Add the public site origin there when configuring production.
4. Add the exact Better Auth callback URL to **Authorized redirect URIs**:

   - Local: `http://localhost:3000/api/auth/callback/google`
   - Production: `https://YOUR_PUBLIC_HOST/api/auth/callback/google`

   Replace `YOUR_PUBLIC_HOST` with the deployed hostname. The path is `/api/auth/callback/google` because the existing App Router Better Auth handler is mounted at `/api/auth/[...all]`.
5. Copy the client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the server environment. Do not expose the secret through a `NEXT_PUBLIC_` variable.

## Promote the first account manually

The Prisma model maps `User` to the PostgreSQL table `"users"`. Its `email` and `role` fields map to columns with those exact quoted names, and the role enum is `"UserRole"`. After Google sign-in, the account is deliberately `CUSTOMER`. Run this statement manually in PostgreSQL to promote the account; the application does not execute it:

```sql
UPDATE "users"
SET "role" = 'SUPER_ADMIN'::"UserRole",
    "updatedAt" = CURRENT_TIMESTAMP
WHERE lower("email") = lower('saimtahir3211@gmail.com')
RETURNING "id", "email", "role";
```

Confirm that exactly one row is returned. If no row is returned, finish Google sign-in first. The update does not change `isActive`, sessions, or any other user data. Once promoted, revisit `/admin`; the existing server-side authorization helper reads the current role from PostgreSQL.
