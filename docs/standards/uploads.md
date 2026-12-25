# Uploads and media

- Put the logic in a small storage module/package: `saveUpload(file)`, `deleteUpload(name)`,
  `resolveUploadUrl(name)`, a shared `MAX_UPLOAD_BYTES`, and `getStorageConfig()` that reads the env at call
  time and throws a clear message if missing.
- **Validate the bytes, not the client.** Detect the real type with `sharp(...).metadata()` (images) or
  `file-type` (magic bytes) against an allow-list; ignore `File.type` and the supplied filename. Reject
  oversized files.
- Store the file under a generated name (`randomUUID()` + extension) — never the client's filename for
  the stored file or its path.
- Keep a database row per upload (url, **original filename**, mime type, size, dimensions) and reference it by
  id from other models, so deleting can check what's using it. The original filename is saved so the user can
  recognise their file in the UI; it is display-only text — sanitise it before saving, escape it when rendering,
  and never use it for paths or type decisions.
- Upload via a Server Action (always, unless the project later calls for something different), **one file per
  call**, and set
  `experimental.serverActions.bodySizeLimit` in `next.config.ts` **derived from `MAX_UPLOAD_BYTES`** (plus a
  little multipart overhead) so the two limits can't drift.
- Render uploads with `next/image` and the optimizer off (`images.unoptimized: true`, `nextjs.md`), passing the
  `width`/`height` stored on the row. Because `unoptimized` serves the URL as-is, no `images.remotePatterns`,
  `dangerouslyAllowLocalIP` or `NODE_TLS_REJECT_UNAUTHORIZED=0` workaround is needed. Only if a project
  deliberately turns the optimizer on does it need `remotePatterns` built from `UPLOADS_BASE_URL`, and in dev
  only `dangerouslyAllowLocalIP: true` (never in production).
- Authorize upload/delete actions through the DAL like any other protected mutation.

Everything above applies to every type. The folder an upload lands in depends on its detected type (from the
bytes, never the client). Uploads are split by type under one `uploads` folder (in the storage the project uses):

```
uploads/
├── images/
│   ├── <uuid>.webp
│   └── thumb/
│       └── <uuid>.webp      same uuid as the image it belongs to
└── videos/
    ├── <uuid>.<ext>
    └── poster/
        └── <uuid>.webp      same uuid as the video it belongs to
```

**Images**

- Detect with `sharp(...).metadata()` and check against the image allow-list **before** converting.
- **Convert on upload.** Resize to a sensible maximum width (never enlarge), apply EXIF rotation, and save as
  **webp** to `uploads/images/<uuid>.webp`. The original is not kept. Then generate a thumbnail with the **same
  uuid and filename** in `uploads/images/thumb/<uuid>.webp`. Both outputs are always `.webp`.
- Skip conversion for types where it loses something: SVG is stored as-is (`<uuid>.svg`, no thumbnail) and
  animated GIF/WebP is either stored as-is or rejected. Record the choice in the project's `CLAUDE.md`.
- Limit sharp's work on small servers: `sharp.concurrency(1)` and process one upload at a time.
- Record url, **thumbnail url**, original filename, mime type (the stored `image/webp`, not the uploaded
  type), size, and `width`/`height` of the stored image on the row. The thumbnail url is nullable (empty for
  SVG) and set only when a thumbnail was generated. Use it for lists and grids, and the full image for detail
  views, always with the stored dimensions.
- `deleteUpload` removes the thumbnail with its image, if there is one. `resolveUploadUrl` resolves both the
  file and its thumbnail (when present).
- Unlike a video poster, a missing thumbnail is not a soft failure: if conversion or thumbnailing fails, the
  upload fails and any files already written are removed.

**Video** — the same rules, plus a poster:

- Detect with `file-type` against a video allow-list (for example mp4, webm, mov), save to `uploads/videos/`.
- Take a poster frame with `ffmpeg` about **one second** into the video and save it as a **webp** in
  `uploads/videos/poster/`, named with the **same uuid** as the video (`<uuid>.webp`). If the video is shorter
  than a second, take the first frame instead.
  ```bash
  ffmpeg -ss 1 -i <video> -frames:v 1 -c:v libwebp <folder>/videos/poster/<uuid>.webp
  ```
- `ffmpeg` should be installed on the server and in dev. Call it with `execFile` and an argument array (never
  a shell string), and use the generated paths only, never the client's filename.
- The poster is **optional**. The upload row has a nullable poster url (alongside url, original filename, mime
  type, size), set only when a poster was generated.
- **Poster failure never fails the upload.** If `ffmpeg` is missing, errors, or produces no file, keep the
  saved video, leave the poster url empty, and `log.warn` it. Don't delete the video or reject the upload.
- Where a poster exists, use it as the `<video poster>` so the page shows an image before the video loads.
  Where it doesn't, the UI shows a fallback (for example a play icon on a neutral background) instead.
- `deleteUpload` removes the poster with its video, if there is one. `resolveUploadUrl` resolves both the file and its poster (when present).
- Video files are large: `MAX_UPLOAD_BYTES` (and so `bodySizeLimit` and nginx `client_max_body_size`) must
  allow for them. If that is impractical, record the exception in the project's `CLAUDE.md`.

## Upload types: images and video
