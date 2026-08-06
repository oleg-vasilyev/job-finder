import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// The page is one file with the client script inlined, so there is no second
// request to get wrong and nothing to cache separately.

const client = (): string =>
  readFileSync(resolve(import.meta.dirname, "..", "pages", "watch-client.js"), "utf8");

const styles = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; height: 100vh; display: grid; grid-template-columns: 1fr 320px;
    font: 15px/1.45 -apple-system, "Segoe UI", Roboto, sans-serif;
    background: #0e1621; color: #e9edf2;
  }
  main { display: flex; flex-direction: column; min-width: 0; }
  #banner { padding: 10px 16px; background: #17212b; border-bottom: 1px solid #0b1218; font-size: 13px; }
  #banner b { color: #dce6f0; }
  #banner span { color: #6d7f8f; margin-left: 8px; }
  #banner.passed b { color: #7ddc9a; }
  #banner.failed b { color: #ff8f8f; }
  #feed { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  .msg { max-width: 640px; padding: 8px 12px; border-radius: 12px; background: #182533; }
  .msg.mine { align-self: flex-end; background: #2b5278; }
  .who { font-size: 12px; color: #7aa6d0; margin-bottom: 2px; }
  .body { white-space: pre-wrap; word-break: break-word; }
  .keys { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
  .keys div { display: flex; gap: 4px; }
  .keys button {
    flex: 1; padding: 7px 6px; border: 0; border-radius: 8px;
    background: #23405c; color: #dce6f0; font: inherit; font-size: 14px; cursor: default;
  }
  .keys button.link { background: #1d3346; color: #8fc7ff; }
  .edits { font-size: 11px; color: #56697a; margin-top: 4px; }
  .divider { color: #6d7f8f; font-size: 12px; text-align: center; }
  aside { background: #17212b; border-left: 1px solid #0b1218; padding: 14px; overflow-y: auto; }
  aside h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: #6d7f8f; margin: 0 0 8px; }
  aside section { margin-bottom: 22px; }
  aside code { color: #8fc7ff; }
  aside li { list-style: none; margin-bottom: 6px; font-size: 13px; }
  aside ul { padding: 0; margin: 0; }
  .col { margin-bottom: 10px; }
  .colname { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #56697a; margin-bottom: 3px; }
  .col.full .colname { color: #7aa6d0; }
  .card {
    background: #22303d; border-left: 3px solid #3a7fbf; border-radius: 5px;
    padding: 6px 8px; margin-bottom: 4px; font-size: 13px;
  }
  #toast {
    position: fixed; left: 40%; transform: translateX(-50%); bottom: 40px;
    background: #000c; padding: 8px 16px; border-radius: 20px; font-size: 14px;
    opacity: 0; transition: opacity .2s;
  }
  #toast.on { opacity: 1; }`;

export const watchPage = (): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>job-finder e2e</title>
<style>${styles}</style>
</head>
<body>
<main>
  <div id="banner"></div>
  <div id="feed"></div>
</main>
<aside>
  <section>
    <h2>The board</h2>
    <div id="board"></div>
  </section>
  <section>
    <h2>Command menu</h2>
    <ul id="menu"></ul>
  </section>
</aside>
<div id="toast"></div>
<script type="module">${client()}</script>
</body>
</html>
`;
