# Q-Fleet website

React, TypeScript, Vite and Tailwind CSS. Setup of the backend and a description of the screens are in the [main README](../README.md).

## Commands

```powershell
npm install
npm run dev      # http://localhost:5173
npm run build    # type check and production build
npm run lint
```

## Configuration

`VITE_API_BASE_URL` is the gateway address, `http://localhost:8090` by default. To change it, copy `.env.example` to `.env.local` and edit the value.

## Structure

```
src/
  pages/        one file per screen
  components/   ui (shared), plan, results, report, history, home
  lib/          run storage, recommendation logic
  api.ts        gateway calls
```
