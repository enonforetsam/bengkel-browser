# Bengkel Browser

Bengkel Browser is the classic local-first project planner. Sketch an idea, connect it to a note, then drag it into **To do**. The same card follows you from the canvas to the task board and timeline.

[Open the canvas](https://bengkel.io/app/#/canvas) · [User guide](app/README.md) · [MIT license](LICENSE)

> **Looking for the workshop?** The command centres, widgets and starter kits that were bundled here now live in the separate [Bengkel workspace](https://github.com/enonforetsam/bengkel-os). [Download the standalone workshop](https://github.com/enonforetsam/bengkel-os/raw/refs/heads/main/Bengkel.html) and open the HTML file in your browser.

![The Kopi Club project in Bengkel, with three notes above the task board and drawing tools on the left](docs/kopi-club.png)

Try an [assignment](https://bengkel.io/app/#/plan/assignment), [hackathon](https://bengkel.io/app/#/plan/hackathon) or [startup launch](https://bengkel.io/app/#/plan/startup). Review the brief, choose a next step in Today and check your evidence before submission.

## Run locally

You need Git and Node.js 22 or newer. The build needs no package installation. Optional local PDF reading and text recognition use the bundled libraries and models in [app/vendor/research](app/vendor/research/NOTICES.txt).

```sh
git clone https://github.com/enonforetsam/bengkel-browser.git
cd bengkel-browser
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/) in your browser. Try the Kopi Club example or start a blank project. The example saves on your first edit. Restart the command after changing source files.

To host your own copy, run `npm run build` and serve the contents of `app/dist/` from an HTTPS static host. The app uses relative asset paths and hash routes. Keep the host and path stable for shared links. The hosted version at bengkel.io also versions its assets and redirects www to the main domain.

## Where your work goes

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

## Contributing

Run `npm test` for the Node.js checks. Browser tests use Playwright with Chromium in temporary profiles and mock the AI providers.

```sh
npm install --no-save --package-lock=false playwright@1.65.2
npx playwright install chromium
npm run test:browser
```

You can also point `PLAYWRIGHT` at an existing Playwright module and `CHROMIUM` at a browser executable. See [the test list](app/README.md#tests) to run individual checks.

For a bug report, include the browser, steps to reproduce with sample data and the result you expected. Keep real projects, keys, backup ZIPs and share links out of public issues. For a pull request, describe the change and the checks you ran. If it affects storage, test a reload and a ZIP restore into a fresh profile.

## License

Bengkel's code and original artwork are available under the [MIT License](LICENSE). The bundled [icons](app/src/icons.js) retain the Lucide ISC notice. The three typefaces ship with their SIL Open Font License notices in [web/fonts](web/fonts/).

The optional document tools and language data retain their [original licenses and notices](app/vendor/research/NOTICES.txt).
