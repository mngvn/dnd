# Put it online

About 20 minutes. Both services have free plans that suit a group of friends.

## 1. Supabase

1. Create a project at <https://supabase.com>.
2. **Authentication > Sign In / Providers**: turn on **Allow anonymous sign-ins** and **Allow manual
   linking**. Turn on Google and Discord too if you want them; each asks for a client ID and secret.
3. **Realtime > Settings**: keep **Allow public access** on. Only version numbers are sent.

## 2. Database tables

From **Connect** in Supabase, copy the **Session pooler** connection string and run, on your
computer:

```bash
DATABASE_URL="postgresql://..." npm run db:migrate
```

Run this again after any update that adds a file to `drizzle/`.

## 3. Vercel

Import the repository at <https://vercel.com/new> and add these environment variables:

| Name                                   | Where it comes from                                           |
| -------------------------------------- | ------------------------------------------------------------- |
| `DATABASE_URL`                         | Supabase > Connect > **Transaction pooler**                   |
| `ENCRYPTION_KEY`                       | Run `openssl rand -base64 32`. Keep a copy somewhere safe.    |
| `NEXT_PUBLIC_SUPABASE_URL`             | Supabase > Project Settings > API                             |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > Project Settings > API keys                        |
| `SUPABASE_SECRET_KEY`                  | Supabase > Project Settings > API keys. Keep this one secret. |

If `ENCRYPTION_KEY` is lost or changed, players have to enter their API keys again.

## 4. Point Supabase at the site

**Authentication > URL Configuration**: set **Site URL** to your Vercel address and add
`https://YOUR-SITE/auth/callback` to **Redirect URLs**.

## 5. Check it

Open `https://YOUR-SITE/api/health`. It answers `{"ok":true}` when the site can reach the database.
Then open the site on two devices, start "The Bell of Hollowmere" and join from the second.

## Going back

In Vercel, open **Deployments**, choose the last good one and select **Instant Rollback**.
