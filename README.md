# Bengkel

Build a workspace for a semester, a startup launch or a small shop. Drag widgets into place, turn a page into a subpage and give each project its own icon. Your work stays in this browser by default.

**[Download the standalone workshop](https://github.com/enonforetsam/bengkel-browser/raw/refs/heads/main/docs/workshop-architecture.html)** · [Workshop guide](docs/workshop-guide.md) · [Classic planner](app/README.md) · [MIT license](LICENSE)

Save the HTML file and open it in a modern browser. Choose **Template packs** to explore eight examples. The file includes the widgets, templates, backgrounds and 216 emoji designs. You can use it offline without installing anything.

![The Bengkel homepage and the student, startup founder and small business owner demos](docs/overview.png)

## Run the full site

Use Git and Node.js 22 or newer. No package installation, API key or cloud account is required.

```sh
git clone https://github.com/enonforetsam/bengkel-browser.git
cd bengkel-browser
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/). Restart the command after changing source files.

| Try | What to do |
| --- | --- |
| [Interactive demo](http://127.0.0.1:4173/#demo) | Switch between Student, Startup founder and Small business owner on desktop. Open a card or drag a note into a column. Reload to reset the demo. |
| [Workshop](http://127.0.0.1:4173/workshop/#centre-student) | Hover over Assignments, press **+** and name the new page. Use **…** to rename, duplicate, move or delete it. |
| [Starter kits](http://127.0.0.1:4173/marketplace/) | Remix a starter, save a private draft or exchange a kit file. There is no public publishing or review service in this edition. |
| [Emoji gallery](http://127.0.0.1:4173/emojis/) | Compare Professional, Fun, Pixel and Plain. Download an icon or a pack. |
| [Classic planner](http://127.0.0.1:4173/app/) | Start with Kopi Club or a blank project. Move the same card between Canvas, Board and Timeline. |

To keep the classic planner at the server root, use `npm run start:classic`. To host the whole site, run `npm run build` and serve `site/dist/` from the root of an HTTPS origin. The classic planner alone builds to `app/dist/`.

## Save your work

The workshop and classic planner use separate stores and backup formats. Local files, localhost and bengkel.io can each have separate data. Use the same browser, address and port to return to a workspace. Export a backup before moving, renaming or replacing a downloaded HTML file or clearing browser data.

In the workshop, open **Data & kits** to export a private backup. A shared kit includes a widget layout and reusable draft text. Check the draft text for personal details before sharing.

### Classic planner

- The browser stores your projects in IndexedDB by default. A supported browser can also write to a folder you select. Each browser profile and origin has its own storage. A localhost copy starts separately from bengkel.io.
- Before switching browsers or clearing site data, use **More options → Download backup**. Keep the ZIP private. **Import backup** restores your notes, drawings, cards and attachments.
- **Share → Start live session** lets a trusted partner edit selected titles and stages over a temporary WebRTC connection. Exchange codes privately. Optional Cloudflare STUN sees your IP address.
- **Share** encodes selected content in a link. Anyone who has the link can read it. Later edits stay local. Links cannot be revoked.
- Planning and drawing work without a key or account. Optional AI requests send the context you select to your chosen provider. The [user guide](app/README.md#local-briefs-and-optional-ai) describes the data and key settings.

## Explore the code

| Area | Start here |
| --- | --- |
| App entry and project views | [index.html](app/src/index.html) and [workspace.js](app/src/workspace.js) |
| Canvas tools, connectors and positioning | [ideas.js](app/src/ideas.js) |
| Project files, storage and backups | [shell.js](app/src/shell.js) and [lib](app/src/lib/) |
| Planning and final checks | [planner.js](app/src/planner.js) and [finish.js](app/src/finish.js) |
| Sources, feedback and exports | [research.js](app/src/research.js) and [studio.js](app/src/studio.js) |
| Direct two-person sessions | [live.js](app/src/live.js) |
| Snapshot links | [share.js](app/src/share.js) |
| Optional provider requests | [chat.js](app/src/lib/chat.js) |
| Static build | [build.js](app/build.js) |

## Workshop source

[The standalone HTML](docs/workshop-architecture.html) contains the application shell and the generated widget and template sections. Edit the [widget sources](docs/widgets), [template packs](docs/template-packs), [theme](web/theme.js) or [emoji artwork](docs/emoji-packs/release/Bengkel-Emojis.zip), then rebuild the embedded sections with Python 3.9+ and Node.js.

```sh
python3 docs/template-packs/build.py docs/workshop-architecture.html docs/workshop-architecture.html --integrated
npm run build
```

The [homepage](site/index.html) and [interactive examples](site/sample.js) run separately from stored workspace data. The kit gallery runs entirely in the browser.

## Contributing

Run `npm test` for the Node.js checks. Browser tests use Playwright with Chromium in temporary profiles and mock the AI providers.

```sh
npm install --no-save --package-lock=false playwright@1.65.2
npx playwright install chromium
npm run test:browser
npm run test:workshop
npm run test:landing
npm run test:gallery
```

You can also point `PLAYWRIGHT` at an existing Playwright module and `CHROMIUM` at a browser executable. See [the test list](app/README.md#tests) to run individual checks.

For a bug report, include the browser, steps to reproduce with sample data and the result you expected. Keep real projects, keys, backup ZIPs and share links out of public issues. For a pull request, describe the change and the checks you ran. If it affects storage, test a reload and a ZIP restore into a fresh profile.

## License

Bengkel's code and original artwork are available under the [MIT License](LICENSE). The workshop includes [Phosphor icons](docs/widgets/system.js) with their MIT notice. The bundled [icons](app/src/icons.js) retain the Lucide ISC notice. The bundled typefaces ship with their SIL Open Font License notices in [web/fonts](web/fonts/).

The optional document tools and language data retain their [original licenses and notices](app/vendor/research/NOTICES.txt).
