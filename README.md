# Ethan Kreuzer: portfolio

The site at [ethankreuzer.com](https://ethankreuzer.com) and its editor, in one Cloudflare Worker. Pushing to `main` puts a new version live in about a minute.

## Editing the site

Sign in at `/admin`. The page itself is the editor.

- **Words:** click them and type.
- **Pictures, videos, PDFs:** drop them anywhere on the page. An outline shows what will happen before you let go. You can also paste a picture, or pick one from the library.
- **Animations:** select something, press Motion, and point at an option to see it on the page. Click to keep it. There are four kinds, and they can be combined: arrive, keep moving, follow the scroll, and react to touch.
- **New sections:** point between two sections and press +, or drag one in from Add.
- **Moving things:** drag cards and pictures directly. Drag a section by its label, or by its star on the map at the left.
- **Width:** drag a blue edge. Sections and cards can fill the whole page.
- **Play** shows the page as visitors see it, with every animation. The three screens beside it show the computer, tablet, and phone sizes.

Your draft is kept on your device as you work. **Publish** makes it live. The menu has earlier versions, a backup you can download, and a way to restore one.

A picture, clip, or file can be up to 20 MB, and the library holds 200 MB. Large photos are made screen-sized before they are uploaded. For longer videos, paste a YouTube or Vimeo link.

### PDFs with their own address

Add the PDF to the `files/` folder in this repository. `files/my-cv.pdf` appears at `/my-cv`.

## Cloudflare

| | |
| --- | --- |
| Worker | `portfolio`, from `worker.mjs` |
| Database | D1, bound as `DB`. Tables are created on the first request |
| Static files | `files/`, bound as `FILES` |
| Secret | `ADMIN_PASSWORD`, at least 16 characters. Set it in Cloudflare and never in this repository. Changing it signs everyone out |
| Deploy by hand | `npx wrangler deploy` |

Pages, settings, and uploads live in the database. A new version of the code does not touch them. Each time you publish, the version before it goes into the history: the latest 40 are kept, along with the last version from the older editor.

## The code

`worker.mjs` is generated, so changes made to it here are lost with the next build. The source is in `work/cloudflare-cms`:

| | |
| --- | --- |
| `server.mjs` | Pages, sign-in, publishing, history, and files |
| `public/schema.js` | What a site can contain. The editor, the page, and the server all follow it |
| `public/page.js`, `site.css` | Draws a page |
| `public/motion.js`, `motion.css` | Animations |
| `public/sky.js`, `geometry.js` | The aurora, and the drawn figures |
| `public/editor.html`, `public/editor/` | The editor |

```
node dev.mjs [backup.json]    the site on this computer, at http://127.0.0.1:4185/admin
node test.mjs                 server tests
node offline-ui.test.mjs      editor and page tests
node build.mjs                makes outputs/ethan-cloudflare
```

To add a kind of section, describe it in `TYPES` in `schema.js`, draw it in `DRAW` in `page.js`, and give it a small picture in `ART` in `editor/trays.js`. Its tools, settings, checks, and undo follow from the description.

When a change to the content rules means an open editor could save something wrong, raise `EDITOR_VERSION` in both `server.mjs` and `editor/main.js`.

The page uses GSAP and Lenis. Their licences are in `public/vendor`.
