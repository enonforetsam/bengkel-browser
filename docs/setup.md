# Set up Bengkel Browser

[Bengkel Browser](../README.md) · [User guide](../app/README.md) · [Contributing](../CONTRIBUTING.md)

## Run locally

You need Git and Node.js 22 or newer. The build needs no package installation. Optional local PDF reading and text recognition use the bundled libraries and models in [app/vendor/research](../app/vendor/research/NOTICES.txt).

```sh
git clone https://github.com/enonforetsam/bengkel-browser.git
cd bengkel-browser
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/) in your browser. Try the Kopi Club example or start a blank project. The example saves on your first edit. Restart the command after changing source files.

## Host your own copy

Run `npm run build` and serve the contents of `app/dist/` from an HTTPS static host. The app uses relative asset paths and hash routes. Keep the host and path stable for shared links. The hosted version at bengkel.io also versions its assets and redirects www to the main domain.

## Where your work goes

- The browser stores your projects in IndexedDB by default. A supported browser can also write to a folder you select. Each browser profile and origin has its own storage. A localhost copy starts separately from bengkel.io.
- Before switching browsers or clearing site data, use **More options → Download backup**. Keep the ZIP private. **Import backup** restores your notes, drawings, cards and attachments.
- **Share → Start live session** lets a trusted partner edit selected titles and stages over a temporary WebRTC connection. Exchange codes privately. Optional Cloudflare STUN sees your IP address.
- **Share** encodes selected content in a link. Anyone who has the link can read it. Later edits stay local. Links cannot be revoked.
- Planning and drawing work without a key or account. Optional AI requests send the context you select to your chosen provider. The [user guide](../app/README.md#local-briefs-and-optional-ai) describes the data and key settings.
