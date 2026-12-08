# Mango Browser — independent private proxy

Mango Browser now includes an independent interactive mode using Chromium on a computer you own. It does not use the existing Mango Proxy tunnel or Firebase. GitHub Pages provides the user interface; the browser engine needs a running local process.

## Start the server

1. Install Node.js 22 or newer on your own Windows, macOS or Linux computer.
2. Download the Mango repository ZIP from GitHub, extract it and open a terminal in the `remote-browser` folder.
3. Run:

   ```sh
   npm install
   npm run setup
   npm start
   ```

   On Linux, use Playwright's documented installation of system dependencies if Chromium reports missing libraries: https://playwright.dev/docs/browsers#install-system-dependencies

4. Copy the private key displayed in your terminal. Do not share it or paste it into GitHub.
5. Open Mango OS → Mango Browser → Independent Proxy. Paste your private key in the app, then press Connect. If your browser blocks local network access, open the standalone local page at http://127.0.0.1:8765 instead. Do not disable browser protections.
6. Try `https://example.com`. You can enter an approved address, click links, switch tabs, scroll, type, and go back or forward.

Keep the terminal running. To stop the server press Ctrl+C. The key is regenerated on each restart unless you set a private MANGO_BROWSER_KEY environment variable.

## Approved websites

By default the server accepts only exact public hostnames `example.com`, `en.wikipedia.org`, and `developer.mozilla.org`, along with their approved static asset hosts. The owner can configure other authorized public sites and their necessary asset hosts by setting the comma-separated `MANGO_BROWSER_HOSTS` environment variable before startup; hostnames only, no paths, IPs, wildcards or credentials. Use only sites and networks you are permitted to access.

## Security and limitations

- Runs only at loopback (127.0.0.1), with a private access key. Do not expose the server or tunnel it to the internet.
- Browser sandbox required; do not run as root or disable the sandbox.
- Browser creates an ephemeral session and closes after inactivity/disconnection. It uses a dedicated limited HTTPS egress proxy with DNS checks and pinned public IPv4 addresses. This is not a hardened multi-user security product; use only with trusted, approved sites on a machine you control.
- The live view is streamed as periodically refreshed images with keyboard and mouse controls, not a general network VPN or a transparent HTTP rewriting service.
- No downloads, uploads, audio, WebSockets, persistent sessions, or system access. Some complex websites will not work.
- No Firebase rules, database, or billing changes are necessary.
