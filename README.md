# Roshift for Mac and Windows

- `content/` is the app: the page, the server behind it and the Roblox Studio plugin. Change things here.
- `shell/` is the window around it, and the automatic updates.
- `studio-plugin/` is the source of `content/Roshift.rbxm`.

**To release an update, push to `main`.** GitHub builds both apps, tries them on a real Mac and Windows computer, and publishes them. Installed apps notice within 3 hours, download it in the background, and use it the next time they open, or right away with Restart in the sidebar. If something fails the tests, nothing is published.

When you change something in `shell/`, raise `SHELL` in `shell/main.js` and `app` in `build/pack.js` by one. Installed apps then download the whole new app (`shell/install.js`) and swap it when you press Restart, or when you close Roshift. Without a change there they only download `content/`, about 1 MB. Raise `shell` in `build/pack.js` too when the new content can't run in the older app.

There are three apps: `Roshift-Mac.dmg` (Apple chip), `Roshift-Mac-Intel.dmg` and `Roshift-Windows.exe`. `build/slim.js` stops the build when one gets bigger than 300 MB.

Push to a branch that starts with `try/` to build and test the same way without publishing.

Try it on your computer: `npm install`, then `npm start`. Test it: `npm run smoke`.
