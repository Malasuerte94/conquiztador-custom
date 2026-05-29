# Conquizitdor

Conquizitdor is a Romanian-only trivia conquest prototype inspired by the old ConQUIZtador format.

## Stack

- `apps/web`: Vue 3 + Vite + Tailwind CSS
- `apps/api`: Express + Node.js
- `packages/shared`: shared TypeScript types
- SQLite: embedded database through Node's built-in `node:sqlite` module
- Realtime multiplayer: Socket.IO over WebSockets

## Question Scope

The seed bank is intentionally limited to:

- Romania, 1990-2026
- IT
- Gaming

All question text, answer options, and explanations are in Romanian.

## Run

```bash
npm install
npm run dev
```

Frontend direct dev server: `http://localhost:5173`

Apache frontend: `http://localhost` or `http://catalin-ene.tplinkdns.com`

API: `http://localhost:4000`

If Apache is already using port 80, use it as the public front door:

```bash
npm run setup-apache-dev
npm run dev
```

Run `npm run setup-apache-dev` again after Apache proxy changes so `/socket.io` is forwarded to the Express server.

For public access when Apache runs inside WSL2, run Windows PowerShell as Administrator:

```powershell
cd \\wsl$\Ubuntu\home\mala\projects\conquizitdor
powershell -ExecutionPolicy Bypass -File .\deploy\windows\setup-wsl-portproxy.ps1
```

Then forward TCP `80` and `443` on the router to the Windows LAN IP.

## Useful API Routes

- `GET /health`
- `GET /api/questions`
- `POST /api/questions/next`
- `POST /api/answers`
- `GET /api/game/demo-state`
