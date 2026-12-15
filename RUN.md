# Run

From this folder:

```bash
npm install --omit=dev
npm start
```

`npm install --omit=dev` installs Express and Socket.IO. Playwright is only for `npm run test:e2e`.

The server reads `PORT` and listens on `0.0.0.0`. If `PORT` is unset, it uses **3000**.

```bash
PORT=8080 npm start
```

Open `http://<host>:<port>/`. The page loads Socket.IO from `/socket.io/socket.io.js` and connects with `io()` and no host, so the browser uses the page’s own origin. Behind an HTTPS reverse proxy or tunnel that is `wss`.
