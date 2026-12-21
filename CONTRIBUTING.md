# Contributing to Bengkel Browser

[Bengkel Browser](README.md) · [User guide](app/README.md) · [Setup and hosting](docs/setup.md)

Choose the part of the planner you want to change, then run the checks below.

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

## Tests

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
