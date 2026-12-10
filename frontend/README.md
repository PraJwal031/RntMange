# Estateflow frontend

Mobile-first React app for the Property Management API.

## Run locally

From PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
npm install
npm run dev
```

The app runs at `http://127.0.0.1:5173` and calls `http://127.0.0.1:8000` by default. The backend must be running and allow `http://127.0.0.1:5173` in `CORS_ORIGINS`. Override the API base with `VITE_API_BASE_URL` when deploying elsewhere.

Run `npm run build` for the production bundle. The service worker is registered only in production and does not cache API responses.
