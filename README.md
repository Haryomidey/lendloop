# LendLoop

**Borrow what you need. Lend what you don’t.** A tool-lending board for a neighborhood, with automated messages.

- **Next.js** (App Router) and **Clerk** for the interface and sign-in
- **Convex** for data, access rules and the message queue
- **n8n** for request notifications and overdue reminders

Contents: [Run it locally](#run-it-locally) · [Host it](#host-it) · [Environment variables](#environment-variables) · [Architecture](#architecture) · [Security](#security) · [Data minimization](#data-minimization) · [Reliability](#reliability) · [Tests](#tests) · [Changes for production](#changes-for-production)

## Run it locally

You need Node 22 or later, Docker, and a free [Clerk](https://clerk.com) account. Convex can run on your machine without an account.

**1. Install and start Convex**

```sh
npm install
npx convex dev
```

Choose a local deployment, or sign in to use the cloud. The first run stops and asks for `CLERK_JWT_ISSUER_DOMAIN`, which comes from the next step. Convex writes its own values to `.env.local`.

**2. Clerk**

1. Create an application in the Clerk dashboard. Copy its two API keys into `.env.local` (see `.env.example`).
2. [Activate the Convex integration](https://dashboard.clerk.com/apps/setup/convex) and copy the Frontend API URL.
3. Under **Sessions → Customize session token**, add these claims. Convex needs the address to send messages:

   ```json
   { "email": "{{user.primary_email_address}}", "name": "{{user.first_name}}" }
   ```

4. Tell Convex which Clerk application to trust, then run `npx convex dev` again and leave it running:

   ```sh
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-app.clerk.accounts.dev
   ```

**3. n8n**

With `npx convex dev` still running, in a second terminal:

```sh
npm run secrets                              # creates n8n/.env and gives Convex its two secrets
docker compose -f n8n/docker-compose.yml up -d
```

A one-time `setup` container imports the credentials and the five workflows and publishes them. The first start takes a few minutes. Later starts skip the import unless a workflow or a setting has changed.

- n8n: http://localhost:5678 (it asks you to create a local owner account)
- Mailbox that catches every email: http://localhost:8025

**4. Start the app**

```sh
npm run dev
```

This starts Next.js and `convex dev` together, so stop the earlier `convex dev` first. Open http://localhost:3000.

**5. Make yourself an admin** (sign in once first)

```sh
npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
```

### Try the automations

- **Notification:** sign in as two people in two browsers. List a tool as one and request it as the other. The email appears in the mailbox, and “Request email sent just now” on the request.
- **Reminder:** a loan has to be past its end date. Change `endDate` of an approved loan to a past day in the Convex dashboard, then open **LendLoop: overdue reminders** in n8n and choose **Execute workflow**. Run it twice: the second run sends nothing.

### Cloud Convex with local n8n

The Convex cloud cannot reach `localhost`. Give n8n a public address with a tunnel, set `N8N_WEBHOOK_URL` in Convex to that address plus `/webhook/lendloop/loan-events`, and set `CONVEX_SITE_URL` in `n8n/.env` to `https://<name>.convex.site`.

### Import the workflows without Docker

Import the files in `n8n/workflows`. Create two **Crypto** credentials with the HMAC secrets and one **SMTP** credential, and select them in the nodes that ask for them. Set your Convex site URL in the **Settings** node of **LendLoop: call Convex**. Publish the shared workflows (3, 4 and 5) before 1 and 2.

## Host it

Three parts: Convex, the Next.js app, and n8n. The last two run on any host that takes Node and Docker.

1. **Convex:** `npx convex deploy` creates the production deployment. Set the four variables below with `npx convex env set --prod`.
2. **App:** build with `npm run build` and start with `npm start`. Set `NEXT_PUBLIC_CONVEX_URL` and the two Clerk keys before building.
3. **n8n:** deploy the `n8n` folder, which has its own `Dockerfile`. Give it a volume at `/home/node/.n8n` and these variables:

| Name | Purpose |
|---|---|
| `N8N_ENCRYPTION_KEY`, `N8N_WEBHOOK_SECRET`, `N8N_CALLBACK_SECRET` | As below. Use new values, not the local ones |
| `CONVEX_SITE_URL` | `https://<name>.convex.site` |
| `RESEND_API_KEY` | Sends through the HTTPS API of Resend, because many hosts block SMTP. Or set `SMTP_*` |
| `EMAIL_FROM`, `OPERATOR_EMAIL` | The sender, and who hears about failed workflows |
| `N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true`, `N8N_INSTANCE_OWNER_EMAIL`, `N8N_INSTANCE_OWNER_PASSWORD_HASH` | The n8n owner, with a bcrypt hash. The container refuses to start without them: otherwise the first visitor could claim it |
| `WEBHOOK_URL` | The public address of n8n |

If the host mounts volumes as root, n8n must run as root to write there. On Railway, set `RAILWAY_RUN_UID=0`.

## Environment variables

| Where | Name | Purpose |
|---|---|---|
| `.env.local` | `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT` | Written by `npx convex dev` |
| | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk API keys |
| Convex | `CLERK_JWT_ISSUER_DOMAIN` | The only token issuer Convex accepts |
| | `N8N_WEBHOOK_URL` | Where Convex sends loan events |
| | `N8N_WEBHOOK_SECRET` | Signs Convex → n8n |
| | `N8N_CALLBACK_SECRET` | Verifies n8n → Convex |
| `n8n/.env` | `N8N_ENCRYPTION_KEY` | Encrypts the credentials n8n stores |
| | `N8N_WEBHOOK_SECRET`, `N8N_CALLBACK_SECRET` | The same two secrets, imported as n8n credentials |
| | `CONVEX_SITE_URL` | Where n8n reaches Convex HTTP actions |
| | `SMTP_*` | Optional. Empty means the local mailbox |

`npm run secrets` generates the secrets and sets the three `N8N_*` values in Convex. No secret is in the code or in the exported workflows.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Next.js + Clerk] -- queries and mutations<br/>with Clerk token --> C[(Convex)]
  C -- signed webhook<br/>loan event --> N[n8n]
  N -- signed HTTP<br/>overdue, claim, result, failure --> C
  N -- email --> M[Mailbox / SMTP]
```

| Path | Contents |
|---|---|
| `convex/tools.ts`, `loans.ts`, `users.ts` | The app’s functions, each with its own access check |
| `convex/automations.ts` | Message queue, claims, results, overdue loans |
| `convex/http.ts` | The four signed endpoints n8n calls |
| `src/app` | Public page, and the signed-in pages under `(app)` |
| `n8n/workflows` | Exported workflows |

**When a loan changes.** The mutation that changes a loan also writes a row to `automations`, in the same transaction. Convex then sends that row to n8n. n8n checks the signature, answers `202`, *claims* the message in Convex, sends the email and writes the result back. The app shows it live on the loan, such as “Reminder sent 2 days ago”.

**Every day at 09:00 UTC.** n8n asks Convex for overdue loans that still need today’s reminder, then uses the same claim, send and write-back steps for each.

| Workflow | Job |
|---|---|
| 1 Request notification | Webhook for new requests and status changes |
| 2 Overdue reminders | Daily schedule |
| 3 Send message once | Claim, send, write back. Shared by 1 and 2 |
| 4 Call Convex | Signs and sends each request. Shared by all |
| 5 Error handler | Reports any failed run |

Decisions worth knowing:

- **The queue is in Convex, not n8n.** A request is never lost because n8n was down when it was made.
- **Only the lender marks a tool as returned.** A borrower who could do it alone could also silence their own reminders.
- **Approving a request declines others for overlapping dates.** Convex transactions make a double booking impossible, even with two clicks at once.
- **Days are counted in UTC**, so the browser, Convex and n8n agree on “today”. Near midnight this can differ from the local date.

## Security

- **Access rules live in the Convex functions.** Hidden buttons and the Next.js route check are only for convenience. A caller’s identity comes from the verified Clerk token, never from an argument.
- **Users** can edit only their own listings and act only on requests for their own tools or on their own borrowing. **Admins** can remove any listing, see all loans and mark trusted lenders. They cannot rewrite a listing or answer a request for someone else.
- **Roles are stored in Convex** and change only through an internal function, which the browser cannot call.
- **Both directions are signed** with HMAC-SHA256, using a different secret each. Convex signs the time and the body. n8n signs the time, method, path and body, so a signature cannot be reused on another endpoint. Messages older than five minutes are refused, and signatures are compared in constant time.
- **A repeated message does no harm.** A captured webhook sent again within five minutes finds its message already claimed or sent.
- **The endpoints are narrow.** With the callback secret, n8n can read overdue loans and report on messages. It cannot read other data or change a loan. It has no Convex deploy key.
- **Secrets** are environment variables in Convex and encrypted credentials in n8n. `npm run check:workflows` fails if an exported workflow contains something that looks like a secret, or data from a real run.
- **n8n and the mailbox** listen on `127.0.0.1` only when run locally.

## Data minimization

- **The public page** gets tool names and categories. No ids, owners, descriptions or dates leave Convex.
- **Neighbors see first names.** Email addresses are shared between the two people only while a loan is approved.
- **The webhook** carries the message key, event, recipient’s first name and address, the other person’s first name, tool name and dates. Nothing else about the loan or either person is sent.
- **n8n deletes successful runs** after about an hour, and failed ones after seven days.
- **Error texts** are shortened, and addresses are removed, before they are stored or emailed to the operator.

## Reliability

| What goes wrong | What happens |
|---|---|
| n8n is down or answers with an error | Convex tries again after 1, 5, 15, 60 and 240 minutes, then marks the message as failed |
| n8n accepts a message and then crashes | Its claim runs out after 10 minutes and Convex delivers the message again |
| The same webhook arrives twice, or a workflow runs twice | Only one run gets the claim, so one email is sent |
| A write-back is repeated | Nothing changes. “Sent” can never be undone |
| Convex does not answer n8n | n8n tries four times, then the run fails and is reported |
| The mail server is down | n8n tries three times and records the failure. Notifications are delivered again, reminders go out with the next run |
| One reminder fails | The others are still sent, and the run is marked as failed |
| Any workflow fails | The error handler reports to the admin page **and** by email, so one broken channel does not hide it |
| n8n stops running altogether | The admin page warns when the daily reminder has not run for 26 hours |

**One limit:** delivery is “at least once”. If an email goes out and n8n then cannot reach Convex to record it, the message is sent again after the claim runs out. A second email is better than none here. The hosted version avoids it: it sends the message key to Resend as an idempotency key, so a repeat within 24 hours is not delivered twice.

## Tests

```sh
npm run check
```

It runs the type checks, the tests and the workflow checks. The tests call the real Convex functions in memory. They cover access for each role, overlapping dates, signatures, retries, repeated webhooks and repeated write-backs.

## Changes for production

1. **Separate deployments and secrets** for development, preview and production, with secret rotation. Rotation needs a short period in which both the old and the new secret are accepted.
2. **A real mail provider** with a verified domain, bounce handling, plus an unsubscribe choice for reminders.
3. **n8n behind HTTPS** on a managed or hardened host with Postgres and backups. Only the webhook path should be public.
4. **Alerts from outside the system.** The admin page has to be opened to be useful. An uptime check should watch n8n and the age of the last reminder run.
5. **Rate limits per user** in Convex. Today there are only fixed caps: 50 listings and 10 open requests each.
6. **Clerk webhooks** for changed addresses and deleted accounts, and a retention rule that removes old loans and messages. An address is now updated only when its owner next opens the app.
7. **Pagination and search.** The board shows the newest 200 tools and one reminder run handles 200 loans.
8. **A time zone per neighborhood** instead of UTC.
9. **A record of admin actions.** Today only the removal of a listing records who did it.
10. **Browser tests and a preview deployment** for each pull request, and a strict Content Security Policy.
