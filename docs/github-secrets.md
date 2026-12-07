# GitHub repository secrets

The deploy workflow (`.github/workflows/deploy-prod.yml`) copies these secrets into the
server's `.env` file on every deploy to `main`. Each secret name is identical to its
variable name in `.env.example`.

Add them under **Settings → Secrets and variables → Actions → New repository secret**:
<https://github.com/amaan608/Electronics_Club_Website/settings/secrets/actions>

## Secrets for the server's `.env`

| Secret name | Required | What to put in it |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string. If MongoDB runs on the server itself, use `host.docker.internal` instead of `localhost`. |
| `BETTER_AUTH_URL` | Yes | Public https URL of the site, e.g. `https://electronics.example.org` |
| `BETTER_AUTH_SECRET` | Yes | Random string of 32+ bytes, e.g. from `openssl rand -base64 48` |
| `SMTP_HOST` | Yes | Mail server, e.g. `smtp.gmail.com` |
| `SMTP_PORT` | Yes | `587` (or `465` for SSL) |
| `SMTP_USER` | Yes | Mail account login |
| `SMTP_PASSWORD` | Yes | Mail account password (for Gmail, an app password) |
| `SMTP_FROM` | Yes | Sender address shown on emails |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID. Leave both Google secrets out to turn Google sign-in off. |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret |
| `SMTP_BACKUP_HOST` | No | Backup mail server, used when the main one fails. Leave out to turn the backup off. |
| `SMTP_BACKUP_PORT` | No | Backup mail port (defaults to `587`) |
| `SMTP_BACKUP_USER` | No | Backup mail account login |
| `SMTP_BACKUP_PASSWORD` | No | Backup mail account password |
| `SMTP_BACKUP_FROM` | No | Backup sender address (defaults to `SMTP_FROM`) |
| `APP_PORT` | No | Host port the site listens on at `127.0.0.1` (default `3004`) |
| `DOCKER_HOST_GATEWAY` | No | Address containers use to reach the server (default `host-gateway`) |

## Secret used only by the workflow

| Secret name | Required | What to put in it |
|---|---|---|
| `SUDO_PASSWORD` | Yes | sudo password of the server user the self-hosted runner runs as. Not written to `.env`. |

## How the injection works

- On each deploy, every secret above that is **set** replaces that variable's line in
  the server's `.env`. Its value is written in single quotes, so `$`, `#` and spaces are
  kept exactly.
- A secret that is **not set** is skipped, so whatever the server's `.env` already has
  for it stays. Lines and comments in `.env` that aren't listed here are never touched.
- Removing a secret from GitHub does **not** remove the variable from the server's `.env`;
  edit the file on the server for that.
- Values are never printed. The log only lists which variable names were set, and
  GitHub masks secret values in logs anyway.
- A value can't contain a single quote (`'`) or a line break; the deploy stops with an
  error naming the secret if one does.
- `.env` is ignored by git and excluded from the Docker image, so it is never committed
  or copied into the image.
