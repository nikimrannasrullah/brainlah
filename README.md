<div align="center">

# 🧠 BrainLah

**The multiplayer party quiz. Play on the TV, answer on your phone.**

2–30 players · English & Bahasa Melayu · Works offline on your home network · No app install

</div>

---

## Contents

1. [Overview](#1-overview)
2. [Technology stack](#2-technology-stack)
3. [Prerequisites](#3-prerequisites)
4. [Local installation (for development)](#4-local-installation-for-development)
5. [Starting the application](#5-starting-the-application)
6. [The host screen](#6-the-host-screen)
7. [The phone controller](#7-the-phone-controller)
8. [The admin dashboard](#8-the-admin-dashboard)
9. [Database configuration](#9-database-configuration)
10. [Adding and managing questions](#10-adding-and-managing-questions)
11. [Deploying with Docker (Ubuntu home server)](#11-deploying-with-docker-ubuntu-home-server)
12. [Playing over the internet with Cloudflare Tunnel](#12-playing-over-the-internet-with-cloudflare-tunnel)
13. [Backup and restore](#13-backup-and-restore)
14. [Troubleshooting](#14-troubleshooting)
15. [Configuration reference](#15-configuration-reference)
16. [Project structure](#16-project-structure)
17. [Testing](#17-testing)

---

## 1. Overview

BrainLah is a game-show style quiz for parties, family nights and classrooms.

- **One big screen.** A laptop or computer connected to a TV runs the host screen: room code, QR code, questions, countdown, answer reveal and leaderboard.
- **Every player uses their own phone.** Players scan the QR code (or type the room code) in their phone browser. Nothing to install, no account needed.
- **Fastest correct answer wins.** Everyone answers independently. Correct answers earn 500 to 1,000 points depending on speed. The answer is revealed to everyone at the same moment.

### Features

| | |
|---|---|
| 🎮 **Two game modes** | **Classic Quiz** (mixed formats, many categories) and **True / False Challenge** |
| 🔤 **Four answer formats, mixed in one game** | Multiple choice (2–4 options), typed text, numeric input (decimals, negatives, fractions, %), true/false |
| 🇲🇾 **Bilingual** | Every screen, question and explanation in English or Bahasa Melayu |
| 📚 **Built-in question bank** | 8,876 bilingual questions in 21 categories (9 Malaysian, 12 international), including a Malaysian Riddles & Teka-teki category and themed riddles in every category, stored locally |
| 🔒 **Server-authoritative** | The server owns timers, answer checking and scoring. Answers are never sent to phones before the reveal |
| 🔁 **Reconnection** | Players and the host can refresh or drop off Wi-Fi and pick up where they left off |
| 🛠️ **Admin dashboard** | Create/edit questions, translations, categories, verification status, import/export, statistics |
| 🏠 **Offline-friendly** | Runs entirely on your own server; no internet or external APIs needed for LAN play |
| 🌐 **Internet-ready** | Works behind Cloudflare Tunnel (HTTPS + secure WebSockets) without port forwarding |

### How a round works

1. The host starts the game and the server picks the next question.
2. The question appears on the TV and on every phone, and the countdown starts.
3. Players answer. Once submitted, the answer is locked and cannot be changed.
4. The question closes as soon as **everyone** has answered, or when the timer reaches zero.
5. The correct answer and a short explanation are revealed to everyone at once, and points are awarded.
6. The same screen shows the updated standings (who moved up or down), then the next question begins automatically. The full podium is shown at the end.

**Scoring:** `score = 500 + round(500 × timeRemaining / timeLimit)` for a correct answer, `0` for a wrong answer or no answer. Timing uses the server's clock only.

---

## 2. Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide icons |
| Backend | Node.js, Express, TypeScript |
| Real-time | Socket.IO |
| Database | SQLite with Prisma ORM (migrations included) |
| Deployment | Docker, Docker Compose, Cloudflare Tunnel (optional) |
| Tests | Vitest, Socket.IO client |

---

## 3. Prerequisites

**To run it on your server (recommended):**

- Ubuntu 22.04 or newer (any Linux with Docker works)
- [Docker Engine](https://docs.docker.com/engine/install/ubuntu/) with the Docker Compose plugin
- Git

**To develop locally:** Node.js 20 or newer (22 recommended) and npm.

Check what you have:

```bash
docker --version
docker compose version
git --version
```

If Docker is missing on Ubuntu, the quickest install is:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # then log out and back in
```

---

## 4. Local installation (for development)

```bash
git clone https://github.com/nikimrannasrullah/brainlah.git
cd brainlah
npm install
cp .env.example .env
```

For local development, edit `.env` and set:

```ini
DATABASE_URL=file:../data/brainlah.db
NODE_ENV=development
ADMIN_PASSWORD=choose-a-password
```

Create the database:

```bash
npx prisma migrate deploy
```

The built-in categories, the first admin account and the question bank are added automatically when the server starts.

---

## 5. Starting the application

**Development** (hot reload; frontend on port 5173, API on 3000):

```bash
npm run dev
```

Open `http://localhost:5173`.

**Production build without Docker:**

```bash
npm run build
npm start
```

Open `http://localhost:3000`.

On start-up the server prints every network address it can be reached on, for example:

```
INFO  [server] BrainLah is running on port 3000 (production)
INFO  [server] On your network: http://192.168.1.50:3000
```

---

## 6. The host screen

**URL:** `http://<server-address>:3000/`

Open this on the computer that is connected to the TV.

1. Click **Host a game**. A room is created with a 5-character room code and a QR code.
2. Click **Game settings** to choose the mode, language, number of questions, time per question, difficulty, categories and player limit.
3. Wait for players to join. You can remove a player by hovering over their name.
4. Click **Start game** once at least 2 players are connected.
5. **Sound:** the TV plays background music (calm in the lobby, upbeat during questions), ticking in the last five seconds, a buzzer when time runs out, a chime on the reveal and a fanfare at the end. Phones play a short sound for right and wrong answers. The speaker button in the top bar turns music and effects on or off and sets the volume. All sound is generated in the browser, so it works offline. Browsers only allow sound after a click, so after refreshing the TV page, click anywhere once.
6. During the game, **Next** skips the wait on the answer screen, and the flag button ends the game early.
7. At the end, choose **Play again** (same players, new questions) or **Return home**.

> **Important:** open the host screen using your server's **network address** (e.g. `http://192.168.1.50:3000`), not `localhost`. The QR code is built from that address (or from `PUBLIC_URL` if set), and phones cannot reach `localhost`. The lobby shows a warning if this happens.

If the host screen is refreshed or loses connection, it reconnects to the same room automatically. While the host is away, the game pauses between questions. If the host does not return within `HOST_RECONNECT_GRACE_PERIOD` seconds (default 120), the room is closed and players are told.

---

## 7. The phone controller

**URL:** `http://<server-address>:3000/play`

- **Scan the QR code** on the TV: the room code is filled in automatically. Enter a nickname and tap **Join**.
- Or open the URL and type the **room code** shown on the TV.

Nicknames must be unique within a room. A room holds up to 30 players; the 31st gets a clear "room is full" message.

**Room leader:** the first player to join becomes the room leader (shown with a crown on the TV). The leader's phone can switch between Classic and True/False Challenge, open the full game settings (categories, difficulty, number of questions, time), and start the game, so nobody needs to touch the TV computer. The host screen keeps the same controls. If the leader leaves, the next player in line takes over.

During the game the phone shows only what is needed: the question, the answer buttons or input box, a timer, and after submitting, **"Answer submitted! Waiting for other players…"**. After each question it shows whether you were right, the points earned, your total and your rank.

If a phone locks or drops off Wi-Fi, reopening the page restores the same player and score.

---

## 8. The admin dashboard

**URL:** `http://<server-address>:3000/admin`

**First login:**

- If you set `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env` before the first start, use those.
- If you left `ADMIN_PASSWORD` empty, a random password is printed **once** in the logs on first start:

  ```bash
  docker compose logs brainlah | grep "generated password"
  ```

Change the password after logging in (**Account** tab).

**Forgot the password?** Reset it from the server:

```bash
docker compose exec brainlah node dist/server/backend/src/database/resetAdmin.js admin 'MyNewPassword123'
```

The dashboard lets you:

- See statistics: total and playable questions, missing translations, accuracy, recent games.
- Create, edit, delete, activate and deactivate questions.
- Set question type, difficulty, time limit, options, correct answer, accepted text answers, numeric tolerance, explanation, image and source reference.
- Edit English and Bahasa Melayu versions side by side.
- Mark questions as Pending, Approved, Needs review or Rejected (also in bulk).
- Manage categories.
- Import and export the whole question bank as JSON.

Admin logins use a signed, HttpOnly cookie. Passwords are hashed with bcrypt. Login attempts are rate limited.

---

## 9. Database configuration

BrainLah uses a single SQLite file.

| Setting | Docker | Local development |
|---|---|---|
| `DATABASE_URL` | `file:/app/data/brainlah.db` (already set in `docker-compose.yml`) | `file:../data/brainlah.db` |
| File on disk | `./data/brainlah.db` next to `docker-compose.yml` | `./data/brainlah.db` |

- **Migrations** run automatically every time the container starts (`prisma migrate deploy`).
- **Seeding** runs automatically on start. It adds missing built-in categories and questions, applies updates to built-in questions (for example a corrected answer or a new difficulty) and removes built-in questions that were retired (listed in `prisma/seed/retired.json`). It **never overwrites** a question you edited in the admin dashboard, and it keeps your approvals and active/inactive choices. To force built-in questions back to their original text, run once with `SEED_OVERWRITE=true`.
- Restarting, rebuilding or updating the container does **not** delete the database, because it lives in `./data` on the server.

What is stored: questions, categories, translations, admin accounts, game configuration, game history, final scores and per-question score history. Live rooms are kept in memory and are cleaned up automatically when abandoned.

---

## 10. Adding and managing questions

### Rules every question follows

- Only questions that are **Approved** *and* **Active** appear in games.
- A question is validated for its type before it can be activated or approved:
  - **Multiple choice:** 2–4 unique options; the correct answer must be one of them.
  - **True / false:** answer is `true` or `false`.
  - **Text input:** at least one accepted answer. Matching ignores case, extra spaces, accents and punctuation, but does **not** do loose fuzzy matching (so "Tokio" is not accepted for "Tokyo" unless you add it).
  - **Numeric input:** the answer must be a number. Players may type `1,000`, `-3.5`, `3/4`, `1 1/2` or `25%`. You can set an exact match or a tolerance (e.g. ±0.5).
- A question is only used in Bahasa Melayu games when its BM text, explanation and options are complete. Missing translations are never replaced with English silently.

### In the dashboard

**Questions → New question.** The editor shows validation errors and warnings live as you type.

### Import / export

**Import / Export** tab:

- **Export** downloads the full bank (categories + questions) as JSON. This is also a handy backup.
- **Import** accepts the same format. Questions with a `seedKey` are updated in place; others are added unless an identical question already exists in that category. Invalid questions are imported as inactive and never approved.

Minimal import example:

```json
{
  "version": 1,
  "categories": [],
  "questions": [
    {
      "categorySlug": "general-knowledge",
      "questionType": "TEXT_INPUT",
      "difficulty": "EASY",
      "questionTextEn": "What is the capital of Japan?",
      "questionTextMs": "Apakah ibu negara Jepun?",
      "correctAnswer": "Tokyo",
      "acceptedAnswers": { "en": ["Tokyo"], "ms": ["Tokyo"] },
      "explanationEn": "Tokyo has been Japan's capital since 1868.",
      "explanationMs": "Tokyo menjadi ibu negara Jepun sejak 1868.",
      "timeLimit": 25,
      "verificationStatus": "PENDING",
      "isActive": true
    }
  ]
}
```

### About the built-in question bank

The 8,876 built-in questions (7,103 multiple choice, 1,011 true/false, 595 numeric, 167 typed answer) are written for BrainLah and stored in `prisma/seed/questions/`. Every category has at least 150 Hard and 150 Expert questions, except **Malaysian Riddles & Teka-teki**, which has 200 riddles split evenly over the four levels. It mixes popular wordplay, modern Malaysian life and a few traditional teka-teki. The other 20 categories also have 18 to 40 riddles each on their own theme (`*-riddles.json` and `logic-riddles-3.json`). **Easy** questions in every category are common knowledge that most people know. **Mathematics** questions are always a single calculation with two numbers and one operator (+, −, × or ÷), with no mixed operations, roots or powers: Easy and Normal can be done in your head, Hard and Expert use bigger numbers. They are generated by `scripts/generate-math.mjs`, which computes every answer. Questions on stable facts and all maths are marked **Approved**. Questions on facts that can change over time (brands, entertainment, sports records and similar) are marked **Needs review** and stay out of games until someone checks and approves them in the dashboard. 39 questions start out as Needs review: filter by that status under **Questions** in the admin dashboard to see them. A quick human review of the bank is recommended before playing with a wide audience. Multiple-choice options are shuffled every time a game starts, so the correct answer can be in any position. **World Geography** includes 190 flag questions ("Which country does this flag belong to?"): Easy uses well-known flags, while Hard and Expert mix in look-alike flags (Chad and Romania are never shown together, since they look identical on screen). Flag images are bundled in `frontend/public/flags/` from [flag-icons](https://github.com/lipis/flag-icons) (MIT), so they work offline on the LAN.

---

## 11. Deploying with Docker (Ubuntu home server)

### First-time setup

```bash
# 1. Get the code
git clone https://github.com/nikimrannasrullah/brainlah.git
cd brainlah

# 2. Create your configuration
cp .env.example .env
nano .env
```

In `.env`, set at least:

```ini
PORT=3000
PUBLIC_URL=http://192.168.1.50:3000        # your server's LAN IP and port
ADMIN_SESSION_SECRET=<paste output of: openssl rand -hex 32>
ADMIN_PASSWORD=<choose a strong password>
```

Find your server's LAN IP with `hostname -I` (the first address, usually `192.168.x.x`).

```bash
# 3. Build and start (first build takes a few minutes)
docker compose up -d --build

# 4. Check it is healthy
docker compose ps
docker compose logs -f brainlah
```

Now open `http://192.168.1.50:3000` on the TV computer and `http://192.168.1.50:3000/play` on phones (all on the same Wi-Fi).

If Ubuntu's firewall is enabled, allow the port:

```bash
sudo ufw allow 3000/tcp
```

### Everyday commands

| Task | Command |
|---|---|
| Start | `docker compose up -d` |
| Stop | `docker compose down` |
| Restart | `docker compose restart` |
| View logs | `docker compose logs -f brainlah` |
| Status / health | `docker compose ps` |

The container restarts automatically after a crash or a server reboot (`restart: unless-stopped`).

### Updating to a new version

```bash
cd brainlah
git pull
docker compose up -d --build
```

Your database in `./data` is kept. New built-in questions are added automatically.

### Changing the port

Set `PORT=8080` (for example) in `.env`, update `PUBLIC_URL` to match, then run `docker compose up -d`.

---

## 12. Playing over the internet with Cloudflare Tunnel

Cloudflare Tunnel lets friends join from anywhere through `https://quiz.yourdomain.com`, with HTTPS and secure WebSockets, **without opening ports on your router**. You need a free Cloudflare account and a domain managed by Cloudflare.

BrainLah keeps working on your LAN at the same time.

### Steps (on the Ubuntu server)

```bash
# 1. Install cloudflared
curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb -o cloudflared.deb
sudo dpkg -i cloudflared.deb

# 2. Log in (opens a link to authorise your domain)
cloudflared tunnel login

# 3. Create a tunnel and point a hostname at it
cloudflared tunnel create brainlah
cloudflared tunnel route dns brainlah quiz.yourdomain.com
```

Create `~/.cloudflared/config.yml` (replace the tunnel ID and username):

```yaml
tunnel: <TUNNEL-ID>
credentials-file: /home/<you>/.cloudflared/<TUNNEL-ID>.json

ingress:
  - hostname: quiz.yourdomain.com
    service: http://localhost:3000
  - service: http_status:404
```

```bash
# 4. Run it as a service so it starts on boot
sudo cloudflared --config ~/.cloudflared/config.yml service install
sudo systemctl enable --now cloudflared
```

Then update BrainLah's `.env` so QR codes use the public address:

```ini
PUBLIC_URL=https://quiz.yourdomain.com
```

```bash
docker compose up -d
```

WebSockets work through Cloudflare Tunnel by default; no extra settings are needed.

**Security notes**

- Cloudflare Tunnel does not replace BrainLah's own security. Use a strong admin password and a long `ADMIN_SESSION_SECRET`.
- With an `https://` `PUBLIC_URL`, admin cookies are marked Secure automatically.
- Optionally protect `/admin` with [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/) for an extra login layer.

---

## 13. Backup and restore

Everything lives in one file: `./data/brainlah.db`.

### Back up

```bash
cd brainlah
mkdir -p backups
docker compose stop
cp data/brainlah.db backups/brainlah-$(date +%F).db
docker compose start
```

You can also download a JSON export of all questions from **Admin → Import / Export** at any time without stopping the game.

**Automatic daily backup (optional):** run `crontab -e` and add (adjust the path):

```cron
0 4 * * * cd /home/<you>/brainlah && docker compose stop && cp data/brainlah.db backups/brainlah-$(date +\%F).db && docker compose start
```

### Restore

```bash
cd brainlah
docker compose stop
cp backups/brainlah-2026-12-10.db data/brainlah.db
docker compose start
```

### Move to a new server

Copy the whole `brainlah` folder (including `data/` and `.env`) to the new server and run `docker compose up -d --build`.

---

## 14. Troubleshooting

| Problem | Fix |
|---|---|
| **Phones can't open the join link / QR code does nothing** | Make sure phones are on the **same Wi-Fi** as the server. Open the host screen via the LAN IP, not `localhost`, or set `PUBLIC_URL`. Check the firewall: `sudo ufw allow 3000/tcp`. Some routers have "AP/client isolation" on guest networks; use the main network. |
| **QR code shows the wrong address** | Set `PUBLIC_URL` in `.env` and run `docker compose up -d`. |
| **"Start game" is disabled** | At least 2 players must be connected, and at least one approved question must match the chosen settings (shown under the button). Try "Mixed" categories or "Any" difficulty. |
| **"No approved questions match"** | Approve questions in the admin dashboard, or choose more categories. Bahasa Melayu games only use fully translated questions. |
| **Port already in use** | Change `PORT` in `.env` (and `PUBLIC_URL`), then `docker compose up -d`. Check what uses the port with `sudo ss -ltnp \| grep 3000`. |
| **Container keeps restarting** | Read the error with `docker compose logs brainlah`. A common cause is that the `./data` folder is not writable: `sudo chown -R 1000:1000 data` or `chmod 777 data`. |
| **Forgot admin password** | `docker compose exec brainlah node dist/server/backend/src/database/resetAdmin.js admin 'NewPassword123'` |
| **Admin logs out after every restart** | Set a fixed `ADMIN_SESSION_SECRET` in `.env`. |
| **Players are kicked back to the join screen when the host refreshes** | They are not removed: the room survives host refreshes for `HOST_RECONNECT_GRACE_PERIOD` seconds. Reopen the host page in the **same browser** to resume. |
| **Works on LAN but not through Cloudflare** | Check `PUBLIC_URL` uses `https://` and your domain, that `cloudflared` is running (`systemctl status cloudflared`), and that the ingress points at `http://localhost:3000` (or your `PORT`). |
| **Check that the server is healthy** | `curl http://localhost:3000/api/health` should return `{"status":"ok",...}` |

---

## 15. Configuration reference

All settings go in `.env` (see [`.env.example`](.env.example)).

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Port on the server |
| `PUBLIC_URL` | *(empty)* | Base URL players use; QR codes and join links are built from it. Empty = the address the host screen was opened with |
| `ALLOWED_ORIGINS` | *(empty)* | Extra allowed browser origins, comma separated. Same-origin and `PUBLIC_URL` are always allowed |
| `DATABASE_URL` | `file:/app/data/brainlah.db` | SQLite file location |
| `ADMIN_SESSION_SECRET` | *(random)* | Secret for signing admin sessions. Set a long random value |
| `ADMIN_USERNAME` | `admin` | First admin username |
| `ADMIN_PASSWORD` | *(random, printed in logs)* | First admin password |
| `NODE_ENV` | `production` | `production` or `development` |
| `DEFAULT_LANGUAGE` | `en` | `en` or `ms` |
| `MAX_PLAYERS_PER_ROOM` | `30` | Upper limit for any room (2–30) |
| `ROOM_CLEANUP_INTERVAL` | `60` | Seconds between abandoned-room sweeps |
| `ROOM_IDLE_TIMEOUT` | `1800` | Seconds a room with nobody connected is kept |
| `HOST_RECONNECT_GRACE_PERIOD` | `120` | Seconds the host may be away before the room closes |
| `REVEAL_DURATION` | `7` | Seconds the answer and standings are shown before the next question |
| `START_COUNTDOWN` | `3` | "Get ready" countdown before the first question |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error` |

---

## 16. Project structure

```
brainlah/
├── backend/src/
│   ├── api/          REST endpoints (public + admin)
│   ├── auth/         password hashing, signed admin sessions
│   ├── database/     Prisma client, seeding, admin reset
│   ├── game/         game engine (Room state machine) and mode registry
│   ├── questions/    validation, answer checking, text/number normalisation
│   ├── rooms/        room manager, room codes, nicknames
│   ├── scoring/      speed-based scoring and ranking
│   ├── sockets/      Socket.IO handlers, event schemas, rate limiting
│   ├── middleware/   auth guard, error handling
│   └── services/     logging, game history persistence
├── frontend/src/
│   ├── pages/host/   TV / host screen
│   ├── pages/play/   phone controller
│   ├── pages/admin/  admin dashboard
│   ├── components/   shared UI (leaderboard, timers, modals…)
│   ├── hooks/ services/ sockets/ i18n/ styles/
├── shared/           types and constants used by both sides
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed/questions/   built-in question bank (JSON)
├── docker/           container entrypoint
├── tests/            unit and multiplayer integration tests
├── Dockerfile
└── docker-compose.yml
```

### Real-time events

Clients send: `create_room`, `host_reconnect`, `update_settings`, `kick_player`, `start_game`, `host_next`, `end_game`, `play_again`, `close_room`, `join_room`, `reconnect_player`, `leave_room`, `submit_answer`.

The server pushes `room_state` (a role-specific view of the room: the host and each player get only what they are allowed to see), plus `kicked`, `room_closed`, `host_replaced` and `session_replaced`.

Game states: `WAITING_FOR_PLAYERS → STARTING → QUESTION_ACTIVE → QUESTION_LOCKED → ANSWER_REVEAL → … → FINAL_RESULTS`, and `FINISHED` when a room is closed.

### Adding a new game mode later

Register it in `backend/src/game/modes.ts` and `shared/constants.ts` (`GAME_MODES`) once it is fully implemented. Only registered modes are shown to hosts.

---

## 17. Testing

```bash
npm test            # unit + multiplayer integration tests
npm run typecheck   # TypeScript checks for server and client
```

The integration tests start a real server and connect many Socket.IO clients to cover: room creation, joining by code, the 31-player limit, duplicate nicknames, removing players, host and player reconnection, all four question formats in one game, speed scoring, double submissions, late submissions, timeouts, answer-leak checks, invalid events and 20 simultaneous answers.

---

<div align="center">

Made for game nights. Jom main! 🎉

</div>
