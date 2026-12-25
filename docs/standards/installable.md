# Installable web apps

**App-specific:** an app meant to live on a phone's home screen (a family app, a field tool) is an installable web
app instead of a native one when quick updates matter more than native features: every deploy reaches every phone the
next time the app opens, with no store review. Decide it in the project grill and record it in `CLAUDE.md`. A normal
site never registers a service worker.

- **Manifest:** `app/manifest.ts` returning `MetadataRoute.Manifest`: `name`, `short_name`, `start_url: "/"`,
  `scope: "/"`, `display: "standalone"`, `theme_color` and `background_color` (the token values: the manifest is the
  one place outside `globals.css` that repeats them, and the `ui tokens` check skips it), and icons at 192 and 512 px
  plus a 512 px `purpose: "maskable"` icon with the logo inside the safe zone. `app/apple-icon.png` (180 px) for iOS.
  Set `appleWebApp` metadata and the `themeColor` viewport export in the root layout.
- **Service worker:** a hand-written `public/sw.js`, no PWA plugin. It caches only what is safe to cache:
  - `/_next/static/*` cache-first: the files are content-hashed and never change
  - page navigations network-first, falling back to a cached `/offline` page that says the app needs a connection
  - nothing else: never server actions, API routes, auth or user data. Stale data is worse than an honest
    "offline" in an app people check for the current state of something
- **Updates reach phones fast:**
  - `next.config.ts` `headers()` serves `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate` and
    `Content-Type: application/javascript`, so the browser always checks for a new worker
  - register it in production only, from a small client component in the root layout:
    `navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })`, and call
    `registration.update()` whenever the app comes back to the foreground (`visibilitychange`)
  - a new worker calls `skipWaiting()` and `clients.claim()`; the page listens for `controllerchange` and shows an
    "Updated, tap to reload" banner rather than reloading mid-task
  - the old version's hashed chunks stay in the cache, so an app left open across a deploy keeps working until it
    reloads
- **Push notifications** (only if the description asks for them): standard Web Push with VAPID keys and the
  `web-push` package. Subscriptions are stored per user and device in the database, removed when a send returns 404
  or 410, and sent from a server action or the cron worker (`deployment.md`), never from the client. VAPID keys are env vars;
  only the public key is `NEXT_PUBLIC_*`. Ask for permission only from a tap on a clear "Turn on alerts" button,
  never on load.
- **iOS Safari:**
  - there is no install prompt: show a one-time hint ("Share, then Add to Home Screen") on iOS when not running
    standalone (`matchMedia("(display-mode: standalone)")`). Android gets a custom install button from
    `beforeinstallprompt`
  - push only works once the app is installed to the home screen (iOS 16.4 and later)
  - the system can clear the app's storage, so nothing the user can't get back lives only on the device
  - `viewport-fit=cover` and `env(safe-area-inset-*)` padding keep the UI clear of the notch and home bar
- **HTTPS everywhere:** service workers and push need it. The local `.dev` domain with mkcert (`environment.md`) is enough to
  develop them. Check with Chrome DevTools' Application panel (Manifest, Service workers) and a Lighthouse run before
  the first release.

## Setting it up

The manifest, icons, `public/sw.js`, its `headers()` entry, the registration
    component and the `/offline` page, before the first feature.
