# Bengkel in the browser

[Open Bengkel](https://bengkel.io/app/) without an account or installation. Describe a goal or paste a list or chat, choose **Start planning**, then **Preview plan**. Local planning uses templates and text parsing. Adjust the proposed cards before **Create project**. You can also **Start blank** or explore Kopi Club. The sample saves on first edit.

## Work with cards

- **Board** keeps ideas above To do, Doing and Done. Drag between them or tap **Make task**. On **Canvas**, drag empty space to pan, zoom, connect notes or draw. Move all three lanes together using the **Task board** grip. **Fit all** brings the whole project into view.
- Paste text or a web address on the board, drop files, or use **More options → Add files**. Pasting three or more lines offers a choice between a project plan and one idea. Open a card to add a checklist, link, file, due date or assignee. Assignee names are labels and send no invitations.
- **Today** shows overdue and due tasks, work in progress and undated tasks ready to start. **Timeline** groups tasks by due date, including completed work. **Present cards** shows selected cards, or the whole project when nothing is selected. Navigate with the left and right arrow keys.
- Use **More options** for the project notes, map, backups and settings. To plan another project, choose **Plan a project**.

Add up to ten files at once. PNG, JPEG and WebP images up to 12 MB are resized locally. PDF, Markdown, text, CSV, Office Open XML and supported audio attachments can be up to 2 MiB each. The 8 MiB project metadata limit includes encoded attachments, images, cards and canvas data.

## Work on the canvas

[Open Canvas](https://bengkel.io/app/#/canvas) to return to your project or try Kopi Club. The example in the workshop saves on your first edit. The homepage demo resets on reload.

- Choose **Shapes and text**, then Rectangle, Ellipse, Diamond, Triangle or Text. Tap once to place an object or drag to set its size. Type directly into a text box. Press F2 to edit a selected shape label or open the card to change the colour and details.
- Drag the corner handle to resize an object. You can also focus the handle and use the arrow keys. Use the connector tool to link ideas. Move an idea into a task lane to start tracking it.
- Use the image or file tool, paste an image or drop files onto the canvas. The browser stores the project and attachments locally. Use **More options → Download backup** to keep a separate copy.

## Share selected cards

Choose **Share** and check the preview. **View only** opens a read-only snapshot. **Template** lets recipients **Save a copy** as a separate editable project. Later changes do not sync. Bengkel has no real-time collaboration service.

Links contain the checked titles, stages and labels. Card notes and checklists are optional. The project name, project notes, drawings, files, images, dates and assignee fields stay out. Text you include can still contain names or URLs. Anyone with the link can read and copy its contents. **You cannot revoke a link.** The snapshot is compressed into the URL fragment. Links are limited to 60 cards, 64 KiB before compression and 8,000 URL characters. If a link is too long, share fewer cards or omit the notes.

## Saving and backups

Projects live in IndexedDB in this browser profile by default. Clearing site data removes that copy. Before switching devices or clearing data, choose **More options → Download backup**. Use **Import backup** to restore the ZIP alongside existing projects. Browsers that support the folder picker can also save to a chosen local folder.

Each project folder holds Markdown notes, including `context.md`, `decisions.md` and `log.md`. The hidden `.bengkel-bench.json` stores the board, images and canvas. Keep it in the ZIP.

## Local briefs and optional AI

Select cards and choose **Ask AI → Agent brief → Copy brief** for local instructions without a key. You can paste the brief into a coding tool of your choice.

With your own OpenAI or Anthropic key, you can request a plan. Select cards and open **Actions…** to group ideas, find gaps, summarise, write a draft or break down tasks. Review suggestions before adding tasks. You can edit a draft and **Save as idea**.

Review the request before sending. A provider receives the planner prompt or the assistant message, applicable recent chat and any selected card context directly from the browser. Card context includes the project name, titles, stage, labels, notes and checklists. Attachments are excluded. API charges may apply.

The key stays in memory by default. Choosing to remember it stores it unencrypted in this browser. **Forget key** clears both copies. Backup files omit the assistant key.

## Build

Run `node app/build.js` from the repository root to generate `app/dist/` with no dependencies. Run `npm start` to build and serve the app locally.

The browser entry point is `src/workspace.js`. It coordinates the canvas, date views, notes, planner, assistant and sharing. The storage and backup functions in `src/shell.js` use the adapters in `src/lib/`. The browser build uses the theme, fonts and map from [web](../web/). It also includes the [shophouse artwork](../site/art/bookshop.svg) and wraps the [secret scanner](../src/core/secrets.js) for the browser.

## Tests

Build first. Set `PLAYWRIGHT` to the Playwright module path and `CHROMIUM` to the Chrome executable if the defaults are unavailable. The AI checks mock provider requests.

```sh
node --test app/test/browser-brain.test.js
node app/test/workspace-data.js
node app/test/browser-check.js
node app/test/sample-check.js
node app/test/ideas-check.js
node app/test/canvas-tools-check.js local
node app/test/planner-check.js
node app/test/assistant-check.js
node app/test/notes-check.js
node app/test/share-check.js
```
