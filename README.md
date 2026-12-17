# paintedpolygons.com

Home of Painted Polygons and RE-WILD, built with [Astro](https://astro.build).

## Commands

| Command           | Action                                   |
| :---------------- | :--------------------------------------- |
| `npm install`     | Install dependencies                     |
| `npm run dev`     | Start the dev server at `localhost:4321` |
| `npm run check`   | Type-check the project                   |
| `npm run build`   | Build the static site to `./dist/`       |
| `npm run preview` | Preview the build locally                |

## Site settings

`src/config.ts` holds the site name, contact email, socials, nav and newsletter list.

## The game

The Play page (`/play/`) embeds the RE-WILD client in an iframe. The client is built and deployed from the
rewild repo to its own bucket; this site only points at it.

Set `PUBLIC_GAME_URL` to the client's origin. Serve the client from a subdomain of this site,
such as `https://play.paintedpolygons.com`: the game keeps its saves in IndexedDB, and browsers
partition the storage of a cross-site iframe, so a same-site origin keeps saves shared between the
embedded and the standalone game. That origin must also be in the asset bucket's CORS
`AllowedOrigins` (see the rewild deployment docs).

The game loads on arrival on devices with a fine pointer. Touch devices and data-saver visitors
get a play button first, and browsers without WebGPU get a message instead.

## Writing a post

Create `src/content/posts/<slug>/index.mdx` with its images beside it. The folder name becomes the
URL (`/blog/<slug>/`). Frontmatter fields are defined in `src/content.config.ts`. Posts with
`draft: true` only show in dev.

Posts can use `<YouTube id="..." title="..." />` without importing it.

Images in a post open full screen when clicked, unless they are inside a link or have `data-no-zoom`. Elsewhere,
use `ZoomImage` in place of `Image` to make a picture open full screen.

## Newsletter

The signup form posts to the [Buttondown](https://buttondown.com) list named in
`NEWSLETTER_USER`. Subscribers added from the site are tagged `website`.

## Contact form

The Contact page form posts to a Scaleway Serverless Function (`functions/contact/handler.js`). Spam is
stopped by a honeypot field and an [ALTCHA](https://altcha.org) proof-of-work check: the function issues a
signed challenge (`GET`), the browser solves it, and the function verifies the solution before sending the
message (`POST`) through Scaleway Transactional Email to a private inbox, with the visitor's address as
`Reply-To`. No third-party service is involved.

One-time setup:

1. **HMAC key**: generate a random secret for signing challenges, e.g. `openssl rand -hex 32`.
2. **API key**: in Scaleway IAM create an application with `TransactionalEmailEmailApiCreate` (or
   `TransactionalEmailFullAccess`) on the project, and an API key for it.
3. **Function**: in Serverless Functions create a namespace and a function named `contact`: runtime Node 22,
   handler `handler.handle`, public. For the first version, run `npm ci` and `npm run build` in
   `functions/contact/`, then upload a zip containing only `dist/handler.js`.
4. **Function settings**:

   | Name               | Kind   | Value                                                       |
   | :----------------- | :----- | :---------------------------------------------------------- |
   | `ALLOWED_ORIGINS`  | env    | `https://www.paintedpolygons.com,http://localhost:4321`     |
   | `MAIL_FROM`        | env    | `contact@paintedpolygons.com` (a TEM-verified domain)       |
   | `MAIL_TO`          | secret | The inbox that receives messages                            |
   | `TEM_PROJECT_ID`   | env    | Scaleway project ID                                         |
   | `TEM_REGION`       | env    | `fr-par`                                                    |
   | `TEM_SECRET_KEY`   | secret | Secret key from step 2                                      |
   | `ALTCHA_HMAC_KEY`  | secret | HMAC key from step 1                                        |

5. **GitHub**: set `PUBLIC_CONTACT_URL` to the function's endpoint and `SCW_CONTACT_FUNCTION_ID` to the
   function's ID. Later pushes to `main` redeploy
   the function code.

## Deployment

Pushing to `main` builds the site and syncs `dist/` to a Scaleway Object Storage bucket, then
purges the Edge Services cache.

| Name                    | Kind     | Value                                          |
| :---------------------- | :------- | :--------------------------------------------- |
| `SCW_ACCESS_KEY`        | secret   | Scaleway API access key                        |
| `SCW_SECRET_KEY`        | secret   | Scaleway API secret key                        |
| `SCW_REGION`            | variable | Bucket region, e.g. `fr-par`                   |
| `SCW_BUCKET`            | variable | Site bucket name                               |
| `SCW_EDGE_PIPELINE_ID`  | variable | Edge Services pipeline to purge (optional)     |
| `PUBLIC_GAME_URL`       | variable | Origin of the RE-WILD client                   |
| `PUBLIC_CONTACT_URL`    | variable | Contact function endpoint                      |
| `SCW_CONTACT_FUNCTION_ID` | variable | Contact function to redeploy (optional)      |

All of these live in the `production` environment of the GitHub repo.
