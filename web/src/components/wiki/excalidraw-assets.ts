// Excalidraw loads its fonts from our own server (public/excalidraw/fonts) instead of a
// foreign CDN – no visitor data goes to third parties (DSGVO).
// The fonts are copied there by `npm install` (scripts/copy-excalidraw-fonts.mjs).
// Must be imported BEFORE @excalidraw/excalidraw.
if (typeof window !== "undefined") {
  (window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = "/excalidraw/";
}
export {};
