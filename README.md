# Roshift for Mac and Windows

- `content/` is the app: the page, the server behind it and the Roblox Studio plugin. Change things here.
- `shell/` is the window around it, and the automatic updates.
- `studio-plugin/` is the source of `content/Roshift.rbxm`.

**To release an update, push to `main`.** GitHub builds both apps, tries them on a real Mac and Windows computer, and publishes them. Installed apps notice within 3 hours, download it in the background, and use it the next time they open, or right away with Restart in the sidebar. If something fails the tests, nothing is published.

When you change something in `shell/`, raise `SHELL` in `shell/main.js` and `shell` in `build/pack.js` by one. Older apps then ask for a new download, because only `content/` can update by itself.

Try it on your computer: `npm install`, then `npm start`. Test it: `npm run smoke`.
