# AniFlex

React + Vite anime catalog with AniList/Tenrai metadata and HiAnime embedded playback.

## Run locally

1. Open a terminal in this folder.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set the server-side environment variables you use.
4. Run `npm run dev`.
5. Open the local URL printed by Vite (usually `http://localhost:5173`).

## HiAnime playback configuration

`HIANIME_API_URL` must be the base URL of your deployed HiAnime API. It may include `/api/v2`, for example:

```env
HIANIME_API_URL=https://your-hianime-api.vercel.app/api/v2
```

Set this variable in Vercel Project Settings → Environment Variables for production deployments. Do not prefix it with `VITE_`; requests are routed through the server-side `/api/hianime/*` proxy.

The playback flow is:

1. Search the HiAnime API using the AniList/Tenrai anime title.
2. Fetch the matching HiAnime episode list.
3. Fetch SUB or DUB servers for the selected episode.
4. Load the returned `iframe` URL in the embedded player.

The embedded player owns its playback controls and subtitle selection. The app can switch episodes, audio mode, and available servers, but cannot read cross-origin player events, control its internal subtitle menu, or reliably detect playback completion for automatic next-episode behavior.

## Existing AniDoc metadata setting

The existing AniDoc proxy remains only for the app's current detail-metadata enrichment flow. If you still use that feature, keep your existing `ANIMEDOC_API_KEY` in your local `.env` and Vercel environment variables. The streaming player no longer imports or calls the AnimeDoc stream resolver.

## Tests

Run `npm test` to test the API proxy and provider resolution logic.
