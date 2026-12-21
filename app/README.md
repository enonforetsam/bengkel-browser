# Bengkel Browser user guide

[Bengkel Browser](../README.md) · [Planning](#plan-and-finish-a-project) · [Canvas](#work-on-the-canvas) · [Sharing](#share-selected-cards) · [Backups](#saving-and-backups) · [Setup](../docs/setup.md)

[Open Bengkel](https://bengkel.io/app/) without an account or installation. Describe a goal or paste a list or chat, choose **Start planning**, then **Preview plan**. Local planning uses templates and text parsing. Adjust the proposed cards before **Create project**. You can also **Start blank** or explore Kopi Club. The sample saves on first edit.

## Plan and finish a project

Try an [assignment](https://bengkel.io/app/#/plan/assignment), [hackathon entry](https://bengkel.io/app/#/plan/hackathon) or [startup launch](https://bengkel.io/app/#/plan/startup). These open editable previews. If your workspace already contains a project, open **More options → Plan a project**.

1. Paste a brief or selected messages, or use **Upload brief** on the first screen or **Import brief** in the planner. The local planner recognises common English and Malay phrases, owners, times and deliverables. Confirm dates, requirements and assignments against the original instructions. An inferred speaker or weekday can be wrong. Times use the device’s local time zone.
2. Review required and suggested cards, estimates, dependencies, and proposed work dates. A work date is a session you can move independently of the due date. A long document needs a shorter excerpt. Only the text you keep becomes part of the plan.
3. Choose **Today** and tell Bengkel how long you have. Open the next card or focus on another unblocked task. Set **Next time** below Notes to leave yourself a reminder. Reloading Today or Timeline returns you to the same view. Handoff from Today starts with the suggested or selected card. Panning and zooming a saved canvas also preserves your position on this device.
4. Open **Timeline** to see sessions and deadlines across projects. A new plan keeps the daily minutes you chose in the preview. **This project** and **All projects** have separate time budgets. Estimates count on the work date or, for unscheduled work, the due date. Unestimated tasks need manual judgement. Defer optional tasks or move sessions. The calendar download contains project names and task titles, uses floating local times, and does not update automatically.
5. Use **Final checks** to pin the real requirements. Finish prerequisites, complete checklist items and attach evidence, such as an image, result, link or a related card. Use **Add evidence** to jump to the evidence field. Saving or cancelling brings you back to the same check. Enter the reviewer’s name or initials when you have verified the work. Bengkel flags some obvious mismatches in written counts and demo runtimes. It cannot verify the quality or completeness of a file. Submit through the official channel before marking it submitted locally. A changed deliverable or replaced evidence needs another review.
6. Select cards and use **Present cards → Rehearse** for a timed run. The timer starts from slide one. After the project, **More options → Clean template** creates a new board with generic milestone names and editable questions. Check the new text before sharing. Use a ZIP to preserve scheduling and dependency fields in a private copy.

## Read, build and share

- **Research** opens a local library. Read a document, select a passage, save a linked quote, and check the page and source details. Select **Use as evidence** on a passage to link it to an unchecked requirement. Review the source yourself. Add book and website details manually. Review the bibliography against the style your course requires. No automatic citation verification is performed.
- **Builder** helps prioritise an MVP, capture interviews and bug reports, make a decision or task, and prepare launch checks. You can save a bug and draft an issue in one step. **Handoff** prepares a message, GitHub issue, coding brief or release notes. Each format keeps separate choices for notes and other optional fields while the dialog is open. Review the selected text before copying it into another tool. Bengkel never sends a message or opens an issue on your behalf.
- **Portfolio** prepares a Markdown or offline HTML case study. Pick the cards, evidence and images you want to include. Check the preview for personal data and confidential screenshots. Keep draft text you need by exporting it before closing.
- The document tools load on demand from the same host. A temporary planner import can be up to 12 MiB. PDF intake supports up to 120 pages and up to 12 scanned pages. The local recognition models are English and Malay. Check the transcription, especially names and numbers. Library attachments use the 2 MiB limit. The bundled PDF.js, Tesseract and model [notices](vendor/research/NOTICES.txt) cover third-party code and assets.

## Work together live

For a two-person review, choose **Share → Start live session**. Pick the titles and stages your partner may see. Use a private channel to send the invitation. Your partner opens it and chooses **Create reply**. Paste their reply code and choose **Connect**. Keep both tabs open. The guest can change shared titles and stages and add cards. A guest can save a separate project. The host reviews and applies changes explicitly.

A direct WebRTC session works best on the same network. Both partners may choose Cloudflare STUN to try other networks. It sees their IP addresses, and connection codes can reveal network addresses. Only exchange codes with a trusted partner. Some networks block direct peers. Bengkel runs no relay or account service. If a connection fails, share a snapshot. Live sessions exclude notes, attachments, provider keys and other card fields. Anything typed into a shared title is visible to the other person.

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

Choose **Share** and check the preview. **View only** opens a read-only snapshot. **Template** lets recipients **Save a copy** as a separate editable project. Later changes do not sync between snapshots. Use the separate live session option for a temporary shared board.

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

Run `node app/build.js` from the repository root to generate `app/dist/` without installing packages. The optional document readers and models are included under their own licenses. Run `npm start` to build and serve the app locally.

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
node app/test/brief-check.js
node app/test/finish-check.js
node app/test/studio-check.js
node app/test/research-check.js
node app/test/live-check.js
```
