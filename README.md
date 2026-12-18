# Muralla

A security console for small financial institutions, with its public website.

Muralla collects the records a bank's systems already produce (logins, downloads, alerts), recognises an attack in them, opens an incident and prepares the report for the regulator. It sits **beside** the bank's systems. It does not replace the firewall or the antivirus, and customer money never passes through it.

"Muralla" is a working name. Check the trademark and the domain before you print it anywhere.

## Contents

1. [What is in this folder](#1-what-is-in-this-folder)
2. [Try it in two minutes](#2-try-it-in-two-minutes)
3. [What each part is for](#3-what-each-part-is-for)
4. [How to show it to a bank](#4-how-to-show-it-to-a-bank)
5. [The attacks it recognises](#5-the-attacks-it-recognises)
6. [Put the website online](#6-put-the-website-online)
7. [Install the console for a client](#7-install-the-console-for-a-client)
8. [Connect the client's systems](#8-connect-the-clients-systems)
9. [Before you call it production ready](#9-before-you-call-it-production-ready)
10. [Change things](#10-change-things)
11. [Problems and answers](#11-problems-and-answers)
12. [Licences](#12-licences)

## 1. What is in this folder

| Path | What it is |
|---|---|
| `site/` | The public website, the report, the blog and a **simulated** console. Plain HTML, CSS and JavaScript. Spanish and English. |
| `app/` | The **real** console: server, database, sign-in, detection rules and connectors. |
| `start-demo.mjs` | Starts both together for a demo. |
| `serve-site.mjs` | Serves only the website. |
| `deploy/` | Examples for the server: Caddy, systemd and the Wazuh script. |
| `licenses/` | Licences of the two typefaces. |

Two consoles, and the difference matters:

- **`site/consola.html`** is for visitors. Everything in it is invented and runs in their browser. The connection tests there are simulated.
- **`app/`** is the product. It receives real events, stores them and can ask a real system to suspend an account.

## 2. Try it in two minutes

**Only the website:** open `site/index.html` with a double click.

**Website and real console:** install [Node](https://nodejs.org) 22.13 or newer, open a terminal in this folder and run:

    node start-demo.mjs

| | Address |
|---|---|
| Website | http://127.0.0.1:3000 |
| Real console | http://127.0.0.1:8080 |
| Sign-in | `demo@muralla.test` / `demo-larga-123` |

Press `Ctrl+C` to stop. Delete the `demo-data` folder to start from zero. There is nothing to install with npm: the project uses no outside packages.

## 3. What each part is for

**Website**

| Page | Purpose |
|---|---|
| `index.html` | Explains the problem and asks for a demo |
| `informe.html` | Report on cyber risk in 2026, every figure linked to its source |
| `blog.html` and the three `blog-*.html` | Articles that show you know the subject |
| `consola.html`, `incidente.html`, `reparaciones.html`, `evidencia.html`, `ajustes.html` | The simulated console, with a "Back to the site" link |

**Console**

| Screen | What the client does there |
|---|---|
| Map | Sees every system. Height and colour show activity; coral means an attack. |
| Incidents | Follows the timeline, completes the steps, watches the 48-hour clock and copies the draft report. |
| Repairs | Sees which flaws to fix first. |
| Evidence | Shows an auditor what is in order, with a log that reveals any change. |
| Settings | Turns on second factor and automatic containment, adds systems and people. |

Roles in the real console: *administrator* (everything), *analyst* (works on incidents), *auditor* (only reads).

## 4. How to show it to a bank

Five minutes, on the simulated console or the real one:

1. **Map.** "Each block is one of your systems." Press *Simulate an attack*.
2. **The attack.** A supplier's password is guessed after 14 attempts, then 1,240 loan records are downloaded. Explain that antivirus sees nothing wrong, because the account is real.
3. **Incident.** Show the timeline, the clock and the report that is already drafted.
4. **Repairs.** Show what to fix first.
5. **Evidence.** Press *Alter a row*, then *Verify now*. The log shows where it was changed. (This button exists only in the simulated console.)
6. Ask: "Would your team have seen this today?"

Say clearly that the demo uses invented data.

## 5. The attacks it recognises

| Attack | What triggers it |
|---|---|
| Stolen account | 10 failed passwords within 10 minutes, then a successful login by the same account |
| Data theft | One export of 1,000 records or more |
| Possible ransomware | 40 file changes on one system within a minute |
| Anything else serious | A Wazuh alert of level 12 or higher |

It recognises **only** these. It will not see an attack on a system that sends it nothing. The numbers are starting points; adjust them with each client (look for `function detect` in `app/server.mjs`).

## 6. Put the website online

The website is static, so any static host works.

1. Open `site/js/config.js` and write your contact email. Every demo button uses it.
2. Upload the **contents** of `site/` to your host.
3. Point your domain at it and turn on HTTPS.
4. Set the security headers. `deploy/Caddyfile` has them ready; on another host, copy the same values.
5. Add your domain to `robots.txt` and create a sitemap if you want search engines to find the articles sooner.

The site loads nothing from other companies, sets no cookies and has no analytics. It remembers the visitor's language and the demo's changes in their own browser.

## 7. Install the console for a client

It runs on **the client's own server**, so their data stays with them. A small Linux server (2 processors, 4 GB) is a sensible start for a pilot; measure with their real volume.

1. Copy `app/` to `/srv/muralla/app` and install Node 22.13 or newer.
2. Create a user for it: `useradd --system --home /var/lib/muralla muralla`
3. Create `/etc/muralla.env`, owned by root, mode 600:

       ADMIN_EMAIL=person@entity.pe
       ADMIN_PASSWORD=a long password of 12 characters or more
       ORG_NAME=Name of the entity
       DATA_DIR=/var/lib/muralla
       HTTPS=1
       TRUST_PROXY=1
       SITE_URL=https://www.your-site.pe

4. Copy `deploy/muralla.service` to `/etc/systemd/system/`, then run `systemctl enable --now muralla`.
5. Put Caddy or nginx in front for HTTPS (`deploy/Caddyfile`). **Never open port 8080 to the internet.** Allow access only from the entity's network or VPN.
6. Sign in, turn on second factor, and remove `ADMIN_PASSWORD` from the file. It is only used on the first start.

| Setting | Meaning |
|---|---|
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First administrator. Used once. |
| `ORG_NAME` | Name shown in the console and the report |
| `DATA_DIR` | Database, keys and daily backups |
| `HOST`, `PORT` | Where it listens. Default `127.0.0.1` and `8080`. |
| `HTTPS`, `TRUST_PROXY` | Set both to `1` behind an HTTPS proxy |
| `SITE_URL` | Shows "Back to the site" in the console |
| `RETENTION_DAYS` | Days to keep events. Default 730. Incident evidence is kept. |
| `RESPONSE_WEBHOOK`, `RESPONSE_SECRET` | The service that really suspends accounts (section 8) |
| `AUDIT_KEY`, `INGEST_TOKEN` | Optional. Created in `DATA_DIR` on the first start. |
| `DEMO` | `1` fills the console with invented data. **Never use it with a client's data.** |

**Backups.** Copy `DATA_DIR` to another machine every day and practise restoring it. Keep a separate copy of `audit.key` and `audit.head`: they prove the log was not altered.

A `Dockerfile` is included in `app/`, but it has not been built or run yet.

## 8. Connect the client's systems

You need written permission from the client first. The token is in `DATA_DIR/ingest.token`; treat it like a password.

**Wazuh** (free; watches servers, PCs and logins). Copy `deploy/custom-muralla` to `/var/ossec/integrations/`, owner `root:wazuh`, mode 750. Add this to `ossec.conf` and restart the manager:

    <integration>
      <name>custom-muralla</name>
      <hook_url>https://muralla.entity.pe/api/ingest</hook_url>
      <api_key>THE TOKEN</api_key>
      <level>3</level>
      <alert_format>json</alert_format>
    </integration>

**The core banking system.** Its developers send one short message for each export:

    curl -H "Authorization: Bearer THE TOKEN" -H "content-type: application/json" \
      --data '{"type":"export","system":"Core","account":"ana","count":1240}' \
      https://muralla.entity.pe/api/ingest

| Field | Value |
|---|---|
| `type` | `login_failed`, `login_ok`, `export`, `file_changed` or `alert` |
| `system` | Name of the system. A new name creates a new block on the map. |
| `account`, `ip`, `count`, `text`, `time` | Optional |
| `level` | Optional, 0 to 16. Wazuh's scale. |
| `id` | Optional. Sending the same `id` twice counts once. |

You can send a list of up to 5,000 events in one message.

**Flaws, with Nuclei.** Scan only systems you have written permission to test:

    nuclei -l hosts.txt -jsonl -o scan.jsonl
    curl -H "Authorization: Bearer THE TOKEN" --data-binary @scan.jsonl https://muralla.entity.pe/api/import/nuclei

**Suspending accounts (optional).** Set `RESPONSE_WEBHOOK` to an `https://` address and `RESPONSE_SECRET` to 24 characters or more. Muralla sends:

    {"action":"suspend_account","incident":1,"account":"ana","at":"2026-12-18T19:18:53.915Z"}

with the header `x-muralla-signature`: the HMAC-SHA256 of the exact body, in hex. The receiver is a small service that you and the client write. It must check the signature, accept the same order twice without harm, and refuse to suspend the accounts the bank cannot operate without. Without this service Muralla never claims that it suspended anything.

Start in alert-only mode for a few weeks. Turn on automatic containment when false alarms are under control.

## 9. Before you call it production ready

It is ready for demos and for a pilot with test data. It is **not** ready to protect a real bank until this list is done.

**Website**

- [ ] Write your email in `site/js/config.js`.
- [ ] Change "bloqueado" and "frenado" to "detectado" in the main map and its caption (`site/js/map.js`, `site/js/pages/index.js`), in both languages. Muralla detects and alerts; it does not block attacks at the edge.
- [ ] Have a lawyer check the report and the article on Peruvian rules, in Spanish and English.
- [ ] Open every source link and confirm the figures. They were collected on 18 and 19 December 2026.
- [ ] Add a privacy notice, terms, and the legal name and address of your company.
- [ ] Confirm the name, the trademark and the domain.

**Console, technical**

- [ ] Run it against a live Wazuh installation. So far it was tested with messages in Wazuh's format, not with Wazuh itself.
- [ ] Write and test the service that suspends accounts with the client's real login system.
- [ ] Test with the client's real volume of events.
- [ ] Try Caddy, systemd and Docker on a real server. The files here are examples and were not run.
- [ ] Restore a backup on another machine.
- [ ] Watch `/api/health` from outside, and send the server's logs somewhere safe.
- [ ] Decide how a person who loses their password or phone gets back in. There is no recovery screen yet.
- [ ] Send alerts by email, SMS or WhatsApp. Today they appear only on the screen.
- [ ] Pay for an **independent penetration test** and fix what it finds.
- [ ] Keep Node updated. The built-in database module is still marked experimental.

**Business and legal**

- [ ] Contract with scope, support hours, response times and limit of liability.
- [ ] Written permission to connect and to scan.
- [ ] Data protection agreement: events contain names and addresses of the client's staff.
- [ ] Insurance for professional liability and cyber risk.
- [ ] Agree who answers at three in the morning.

A realistic order: two or three of your own computers with Wazuh, then a friendly pilot in alert-only mode, then the penetration test, then the first paying client. For one small entity, a rough guess for the installation is 2 to 6 weeks, mostly waiting for approvals and their developers.

## 10. Change things

| To change | Edit |
|---|---|
| Contact email | `site/js/config.js` |
| Text of a page | The Spanish appears **twice** in `site/<page>.html`: inside `<template id="page">`, which is what visitors see, and above it in `<div id="app">`, which search engines read. Change both. |
| English text | The `EN` list at the top of `site/js/pages/<page>.js`. The left side must match the Spanish exactly. |
| Names on the 3D map | The bottom of `site/js/map.js` |
| Colours | Night `#07080e`, panel `#10142a`, cobalt `#2f4dff` and `#3d5aff`, ice `#eef0f7`, coral `#ff5a36` |
| Detection rules | `function detect` in `app/server.mjs` |
| Console texts | `app/public/text.js`, Spanish first and English second |

Changes made later on the Claude design canvas do not reach this folder by themselves.

After changing the app, run the tests:

    node --test app/test.mjs

## 11. Problems and answers

| Problem | Answer |
|---|---|
| `node` is not recognised | Install Node, then open a new terminal |
| "One part stopped" | Another program uses the port. On Mac or Linux: `SITE_PORT=3001 APP_PORT=8081 node start-demo.mjs`. In PowerShell: `$env:SITE_PORT=3001; $env:APP_PORT=8081; node start-demo.mjs` |
| The password is not accepted | It was fixed on the first start. In the demo, delete `demo-data` and start again. |
| "Demasiados intentos" | The sign-in limit. Wait a few minutes. |
| `RESPONSE_WEBHOOK must be https` | Muralla refuses to send a suspend order over an unencrypted link |
| `401` when sending events | Wrong token. Use the one in `DATA_DIR/ingest.token`. |
| Events arrive but no incident opens | They must meet a rule in section 5 |

## 12. Licences

The code was written for this project. The typefaces Host Grotesk and Geist Mono use the SIL Open Font License (`licenses/`). Wazuh and Nuclei are separate programs under their own licences; this folder does not include them.
