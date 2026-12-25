# Uploads on the server's disk

Media is saved to **local disk on the server and served by nginx** — no object storage, no database blobs.

- Env: `UPLOADS_DIR` (absolute path, **outside** the app folder, where each deploy is a new folder,
  e.g. `/srv/<project>/uploads`) and `UPLOADS_BASE_URL` (public URL nginx serves it under, e.g.
  `https://<host>/uploads`). In dev both point at a folder in the repo (gitignore `uploads/`).
- nginx maps the uploads URL path straight to `UPLOADS_DIR` as static files. In a monorepo, both apps read the
  same folder with no copying.

## Deployment

- nginx serves `/uploads/` straight from `UPLOADS_DIR` with `alias`, and sets `client_max_body_size` to at least the
  upload limit plus overhead (nginx's 1 MB default silently rejects uploads). See `templates/config/nginx-vhost.conf`.
- Uploads live **outside** the app and migration folders, e.g. `/srv/<project>/uploads`, so a deploy can't wipe them.

## Private files

A file only some people may see (an invoice, a client's documents, a personal photo) is never in the public folder.
Projects with private files also follow `auth.md`.

- Save it under `PRIVATE_UPLOADS_DIR` (absolute, outside the app and outside `UPLOADS_DIR`), and mark its row private.
- The browser asks a route handler for it. The handler checks the session **and that this user may see this row**
  through the DAL, then answers with `X-Accel-Redirect` and no body, so nginx sends the file:

  ```nginx
  location /protected-uploads/ {
      internal;                 # nobody can request this path directly
      alias /srv/<project>/private-uploads/;
  }
  ```

- Build the redirect path from the stored name, never from anything in the request. Set `Content-Type` from the row,
  `Content-Disposition` with the sanitised original filename, and `Cache-Control: private, no-store`.
- Test that a signed-out request and another user's request are both refused.
- Include the folder in the server's nightly backup (`FILE_PATHS`, `deployment.md`).
