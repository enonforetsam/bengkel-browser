# Bengkel widgets

[Workshop guide](../workshop-guide.md) · [Rebuild and test](../../README.md#workshop-source)

The eight starters use the same frame. Each panel answers a different question. Open a linked centre below for the worked example. Create a command centre from the gallery to try the first action on a clean desk.

## Design a widget

1. **Name the decision.** Write the question this widget answers before laying it out. A week needs aligned dates. A proof needs an image and a verdict. A balance needs an amount, its deductions and the source record.
2. **Make the empty state useful.** Offer a specific first action in the place where work will appear. Keep empty dates available. Use examples only in the example workspace. A missing quantity is different from a recorded zero.
3. **Show the evidence.** Give counts a unit, money a currency and progress a denominator. Keep row details close to the decision. Let the person open the original or see the rest of the list. Use a label alongside colour for every status.
4. **Keep the frame predictable.** Never add a coloured stripe along either side. Use a whole-row tint and type weight for selection. Use the shared title, focus button and menu. Put work actions inside the body. Leave rearrangement to Edit layout and keep the keyboard route available.
5. **Handle private material deliberately.** Build share copies from the permitted fields. Leave teacher keys, personal calendar entries, notes and payment data outside learner copies. Make unsaved input explicit. Marking work done alone never confirms a payment.
6. **Check both widths.** A narrow tile on a desktop needs the same care as a phone. Let words wrap, preserve column associations, stack decisions in reading order and keep the primary control visible. Check focus, Escape and restoration after a layout change.

## Shared parts

- `page-actions.js` and `page-actions.css` handle sidebar subpage creation, the actions menu, rename and duplication. Each copied page gets a new ID. Widgets continue to read the same workspace records.

- `sidebar.js` and `sidebar.css` implement pointer, touch and keyboard moves. `railOrder` stores stable module and page IDs. The sidebar groups use existing module pins, page parents and an optional section for a top-level page. Keep `sources` in installation order because records use those indices. The move handlers update links and breadcrumbs without remounting open widgets.

- `pages.js` and `pages.css` connect the sidebar, page picker, breadcrumbs and per-page layouts. `pageDesk()` selects the centre, a stable module ID or a child page. Widgets use shared workspace records and local presentation settings. Backups store the tree under `pages` and validated icon keys under `pageIcons`. `test-pages.cjs` exercises both browser engines.

- `system.css` maps the [shared theme](../../web/appearance.css) to the workspace colours, type hierarchy, header, focus view, library and menu. `system.js` supplies the shared icons, behaviour, catalogue and task lists. The 15 [Phosphor Duotone icons](https://github.com/phosphor-icons/core) include the MIT notice in this file and the offline builds.
- `personalise.js` and `personalise.css` handle names, badges, image resizing and the full workspace background. Keep images in private workspace backups and out of public handouts and portable kits. Six of the shared icons are also available as command centre badges.
- `badge-picker.js` and `badge-picker.css` provide the offline picker on the heading and in Personalise. The workshop embeds the SVGs from the emoji release. A workspace stores a validated `appearance.glyph` such as `plain:kopi` in its backup. Keep these keys stable across releases.
- `layout.js` and `layout.css` define the starting arrangements, tile sizes and editor. Each workspace owns its arrangement. Use Defaults to preview a fresh starter, then Done or Cancel.
- `student`, `teacher`, `tutor` and `counter` each have a renderer and stylesheet. `studio` covers development and freelance work. `commerce` covers operations and founders. Keep widget-specific styles inside the widget.
- The catalogue also offers shared views and a task list for each module. A list uses the same controls and can filter work and limit its rows. A widget can be removed and added again without deleting its records.

## Starter reference

The examples illustrate how to read the widgets. Personal workspaces use their own records and entered amounts. A sample code change, campaign or proof is an example of the decision. Connecting an external service is separate.

### [Study Hub](../workshop-architecture.html#centre-student)

Give the week the most space. Keep the brief, recall practice and sources within reach.

| Widget | What the person needs to do | Interaction and information |
| --- | --- | --- |
| Study week | Plan a day without losing the week. | Choose a date to see its work alone. The plus under each day starts a study block for that date. |
| Assignment check | See what the assignment still needs. | A source count gives the progress bar a unit. The next line names the missing work and its deadline. |
| Practice again | Try the question before seeing the solution. | The answer stays covered until requested. The scratch area labels the attempt as unsaved, so practice never feels like a submission. |
| Reading list | Return to a passage while writing. | Numbered sources keep the subject and reading status close. Save the title, quotation and page together. |

### [Classroom](../workshop-architecture.html#centre-teacher)

Run the lesson on the left. Use evidence from the class to decide what needs another pass on the right.

| Widget | What the person needs to do | Interaction and information |
| --- | --- | --- |
| Lesson timeline | Keep the learning goal in view while teaching. | Choose the lesson and step through the stages. Each stage has a teaching prompt, so the teacher can move on without opening the full plan. |
| Learner handout | Check exactly what learners will see. | The paper preview leaves room for working. Only learner fields reach the shared text and printable copy. The answer key stays private. |
| Needs review | Turn a common error into a teaching decision. | Read the affected group, the misconception and the suggested next step together. Open and Done keep earlier reviews available. |
| Catch-up packs | Give an absent learner a way back in. | Open the linked handout directly from the pack. Use the class, date and completion filter to find unfinished follow-up. |

### [Tutoring Studio](../workshop-architecture.html#centre-tutor)

Separate private study from teaching commitments. Keep lesson prep, offered times and fees beside the week.

| Widget | What the person needs to do | Interaction and information |
| --- | --- | --- |
| My study & tutoring week | Find a teaching slot without sacrificing study time. | Two lanes share one date column. Add a study block or a lesson on the right day, then check the updated week when a lesson moves. |
| Next lesson | Prepare the next session in teaching order. | The preparation date sits above a short numbered sequence. Open the plan for the full lesson. |
| Available slots | Offer a few times without sharing the calendar. | Preview, copy or download just the proposed slots. Study blocks, private lessons and fees stay out of the learner copy. |
| Session fees | Check a fee after the lesson. | Review the dated record separately from the timetable. Recording the fee leaves payment collection to the tutor. |

### [Dev Workspace](../workshop-architecture.html#centre-builder)

Read the proposed change against its checks, then review requests and the cost of each attempt.

| Widget | What the person needs to do | Interaction and information |
| --- | --- | --- |
| Change review | Check what changed before accepting a revision. | The example pairs file and line numbers with plus and minus signs. An empty review starts with scope and permitted files. |
| Release checks | Find the failing case behind a release decision. | The pass count leads into the individual cases. Keep the input, outcome and written verdict together so a failed check is easy to reproduce. |
| Feature queue | Tell a new capability from a defect. | Features and bug reports have separate counts and entry points. Capture the expected behaviour for a feature or the steps to reproduce a bug. |
| Model usage | Decide whether another run fits the budget. | Compare recorded costs line by line. The remaining amount sits below the deductions so the arithmetic is visible. |

### [Retail Desk](../workshop-architecture.html#centre-shop)

Keep selling on the left. Check takings and stock at a glance, then follow a receipt across the full width.

| Widget | What the person needs to do | Interaction and information |
| --- | --- | --- |
| Point of sale | Build a basket from the products on the counter. | Pick a product by its picture, name and price. The basket keeps the item count and total together. Search appears as the catalogue grows. |
| Today’s sales | Read the same day by payment method or hour. | The total stays in place while the breakdown changes. The hourly view identifies the busiest time. |
| Low stock | Know which product needs replenishing. | Show the remaining quantity beside the product variant and its minimum. Open inventory for the stock change. |
| Recent sales | Find a sale without scanning the whole till history. | Filter by payment method. The receipt number, time and amount stay aligned for comparison. |

### [Operations Hub](../workshop-architecture.html#centre-small)

Put the order across the top. Give shortages, outstanding money and delivery commitments their own space beneath it.

| Widget | What the person needs to do | Interaction and information |
| --- | --- | --- |
| Production | See which batch still needs packing. | A packed count sets the scale for the batch breakdown. The remaining work and the next blocker share the same view. |
| Materials needed | Work out exactly how much to buy. | The shortfall leads. Available and required quantities sit underneath so the buyer can check the number before ordering. |
| Balances due | Confirm the balance before following up. | Read the agreed total, deposit and remainder in order. The due date connects the arithmetic to a follow-up. |
| Dispatch schedule | Match a delivery to the person handling it. | Scan dates down the left and check the order, time, owner and status on the same row. |

### [Founder HQ](../workshop-architecture.html#centre-entrepreneur)

Start with the cost of a qualified response. Follow the campaign through the publishing week, conversations and approved copy.

| Widget | What the person needs to do | Interaction and information |
| --- | --- | --- |
| Campaign results | Judge a campaign by what people did. | Compare enquiries, requests and wins with the spend. The example shows how much one sample request cost. |
| Social calendar | Find an open publishing day. | Day counts show the rhythm of the week. Choose a date to narrow the plan or start a post on a free day. |
| Leads | Pick the next conversation to follow up. | Each row pairs a business with a contact and a stage. Open and new counts distinguish the backlog from recent enquiries. |
| Brand library | Reuse the approved wording. | Copy the exact line beside its source record. Keep the asset name and usage details with the wording. |

### [Client Studio](../workshop-architecture.html#centre-freelance)

Lead with the work the client sees. Keep scope, invoicing and reserved hours tied to the approval decision.

| Widget | What the person needs to do | Interaction and information |
| --- | --- | --- |
| Client approvals | Identify the proof still waiting for sign-off. | Numbered previews carry a written decision. The approval count above the row makes the remaining request clear. |
| Scope changes | Clarify the extra work before agreeing to it. | Compare the agreed deliverable and the new request with the pricing decision. Keep the original quote within reach. |
| Outstanding | Check what can be invoiced on approval. | Deduct the confirmed deposit from the quote. The outstanding amount stays beside the sign-off it depends on. |
| Retainer hours | Reserve time against the client’s allowance. | The weekly strip counts plans due. The reservation below gives the client, timing and hours, keeping planned work distinct from logged time. |
