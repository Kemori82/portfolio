# Ethan Kreuzer: portfolio

The site at [ethankreuzer.com](https://ethankreuzer.com) and its editor, in one Cloudflare Worker. Pushing to `main` puts a new version live in about a minute.

## Editing the site

Sign in at `/admin`. The page itself is the editor: click anything on it, and every option it has opens in the panel beside it. On a phone the panel pulls up from the bottom.

- **Anything:** words, pictures, cards, sections, the menu bar, the footer, small labels, and lines all have their own options, in tabs. Type in "Find an option" to search all of them at once. The names at the top of the panel lead from a word to its card, its section, and the page.
- **Words:** click them and type.
- **Pictures, videos, PDFs, Lottie animations, and .csv files:** drop them anywhere on the page. An outline shows what will happen before you let go. A .csv becomes a graph.
- **Graphs:** press Add, then Graph. There are eleven kinds. Type the numbers in the panel, or paste them from a spreadsheet.
- **Backgrounds:** click an empty part of the page and open Background. There are sixteen kinds, and they can be stacked. A section can have its own.
- **Style:** the ready-made styles set the colours, fonts, and background of every page in one click. Everything can be changed one by one below them.
- **Animations:** select something, open Motion, and point at an option to see it on the page. Click to keep it. They can be combined: arrive, keep moving, follow the scroll, when pointed at, when clicked, and drawn on it.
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
| Static files | `files/`, bound as `FILES`: the PDFs, and the animation libraries in `files/vendor/` |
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
| `public/look.js` | Turns chosen looks and the theme into styles |
| `public/motion.js`, `motion.css`, `effects.js` | Animations, party effects, pointers, and page openings |
| `public/back.js`, `shaders.js`, `sky.js` | Backgrounds |
| `public/charts.js`, `blocks.js`, `geometry.js` | Graphs; sliders, counters, and things to throw; the drawn figures |
| `public/load.js`, `vendor/` | Fetches a library the first time a page needs it |
| `public/editor.html`, `public/editor/` | The editor |

```
node dev.mjs [backup.json]    the site on this computer, at http://127.0.0.1:4185/admin
node test.mjs                 server tests
node offline-ui.test.mjs      editor and page tests
node build.mjs                makes outputs/ethan-cloudflare
```

To add a kind of section, describe it in `TYPES` in `schema.js`, draw it in `DRAW` in `page.js`, and give it a small picture in `ART` in `editor/shelves.js`. Its options, checks, and undo follow from the description. A new look goes in `LOOK` and `look.js`, a new animation in `MOTION` and `motion.js`, and a new background in `BACKS` and `back.js`.

When a change to the content rules means an open editor could save something wrong, raise `EDITOR_VERSION` in both `server.mjs` and `editor/main.js`.

A page only loads the libraries it uses. They are GSAP, Lenis, Animate.css, Magic, CSShake, anime.js, mo.js, Typed.js, Rough Notation, Rough.js, vanilla-tilt, Vivus, canvas-confetti, fireworks-js, cursor-effects, Three.js, Vanta, tsParticles, Granim, Zdog, Matter.js, Swiper, GLightbox, CountUp, and Lottie. Their licences are beside them in `public/vendor`.
