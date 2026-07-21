# Sortwise web prototype (archived)

> This is the preserved web prototype. It is not the production application. Product implementation now starts in [`apps/sortoria`](../../apps/sortoria/README.md).

Sortwise uses native JavaScript modules, so it must be opened through HTTP. Opening `index.html` directly with a `file://` URL is intentionally unsupported by browser security rules.

## Run locally

From this directory:

```powershell
npm start
```

Then open [http://127.0.0.1:4173](http://127.0.0.1:4173). Keep the terminal running while using the app; press `Ctrl+C` to stop the server.

## Test on a phone

Connect the phone and computer to the same trusted network, then run:

```powershell
npm run start:lan
```

Open `http://<computer-lan-ip>:4173` on the phone. Windows Firewall may ask whether Python can accept connections; allow only the network profile you intend to use.

## Tests

```powershell
npm test
```

Console messages whose source starts with `moz-extension://` or another extension URL come from installed browser extensions, not from Sortwise.
