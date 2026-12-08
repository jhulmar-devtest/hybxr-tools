# Hybxr Tools

A small, browser-first toolbox built with Vite, React, TypeScript, React Router, and Tailwind CSS. The resume builder and caption editor work in the browser; the caption editor downloads its selected Whisper model the first time it is used.

## Run locally

Install a current Node.js LTS release, then open PowerShell in this folder:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. Keep that terminal open while developing. Vite handles the React modules, TypeScript, npm dependencies, and hot updates; Live Server is not used for this development workflow. Laragon's Apache and PHP services are not required while using Vite.

## Build and preview

```powershell
npm run build
npm run preview
```

The build is written to `dist`. To serve it through Laragon/Apache, point the site's document root at `dist`; the included `public/.htaccess` provides the route fallback used by the tool URLs. The GitHub Pages workflow copies the app shell to `404.html` so direct visits to tool routes can load the React app. If hosting the app below a URL subfolder, set the matching Vite `base` and React Router `basename`.

## Add a tool

1. Create a feature folder under `src/features/`.
2. Add the tool page and its styles there.
3. Lazy import the page in `src/App.tsx` and add its route and a card in the `tools` list.

Keeping tools in separate route chunks means a future tool can have its own dependencies without increasing the code loaded by every visitor up front.

## Privacy and storage

Resume content and caption style settings are stored in browser local storage. Captioning and video export run in the browser. Whisper model files are fetched from Hugging Face when needed and cached by the browser/runtime; video files are not sent to an application server.
