# Gramsaathi — web

Next.js front end for the Gramsaathi backend (`../backend`).

## Run

1. Backend (port 5000):

```bash
cd ../backend && python3 app.py
```

2. Website (port 3000):

```bash
npm install && npm run dev
```

Open http://localhost:3000. Every `/api/*` request is forwarded to the backend. To point at another machine, set `GRAMSAATHI_API=http://<ip>:5000`.

## Pages

- `/`: landing page
- `/kiosk`: the voice kiosk (mic, camera scan, live check, slip, WhatsApp QR)
- `/dashboard`: panchayat officer view
- `/track`: complaint tracker

## Pictures

Put `hero-kiosk.jpg`, `document-scan.jpg` and `haq-parchi.jpg` in `public/visuals/`. They replace the built-in animated placeholders automatically.

The mic and camera need `localhost` or HTTPS.
