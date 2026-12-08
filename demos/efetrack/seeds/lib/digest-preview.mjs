// The «seguimiento» demo's last scene: how the Monday digest lands in Slack.
//
// Playwright cannot record Slack, and the demo project has no channel. So the
// message is built by efetrack's own `digestMessage` (digest-blocks.ts, run in the
// efetrack checkout) from the demo project's real data, and drawn here as a Slack
// message. The demo page declares it as a preview.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = process.env.EFETRACK_DIR ?? join(HERE, "../../../../../feature-tracker");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Slack mrkdwn → HTML: <url|text>, *bold*, _italic_, line breaks. */
function mrkdwn(text) {
  const links = [];
  let s = text.replace(/<([^|>]+)\|([^>]+)>/g, (_, url, label) => {
    links.push(`<a href="#" title="${esc(url)}">${label}</a>`);
    return `\u0000${links.length - 1}\u0000`;
  });
  s = s.replace(/&(?!amp;|lt;|gt;)/g, "&amp;");
  s = s.replace(/\*([^*\n]+)\*/g, "<b>$1</b>").replace(/(^|\s)_([^_\n]+)_/g, "$1<i>$2</i>");
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)]);
  return s.replace(/\n/g, "<br>");
}

export function writeDigestPreview(file, input) {
  const raw = execFileSync(join(APP, "node_modules/.bin/tsx"), ["--conditions=react-server", join(HERE, "digest-blocks.ts")], {
    cwd: APP, input: JSON.stringify(input), encoding: "utf8",
    env: { ...process.env, APP_URL: "https://efetrack.adavance.com", DATABASE_URL: "postgresql://unused@localhost:1/unused" },
  });
  const message = JSON.parse(raw);
  if (!message) throw new Error("the digest is empty: nothing to show");
  const blocks = message.blocks.map((b, i) => `
      <div class="block${i === 0 ? " head" : ""}">
        <div class="text">${mrkdwn(b.text.text)}</div>
        ${b.accessory ? `<span class="button">${esc(b.accessory.text.text)}</span>` : ""}
      </div>`).join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>#logistica-sur-efetrack</title>
<style>
  body { margin: 0; font: 15px/1.47 -apple-system, "Segoe UI", Lato, "Helvetica Neue", Arial, sans-serif; color: #1d1c1d; background: #fff; }
  .top { height: 49px; border-bottom: 1px solid #ddd; display: flex; align-items: center; padding: 0 20px; font-weight: 900; font-size: 18px; }
  .top small { font-weight: 400; color: #616061; font-size: 13px; margin-left: 12px; }
  .msg { display: flex; gap: 8px; padding: 24px 20px 8px; max-width: 860px; }
  .avatar { width: 36px; height: 36px; border-radius: 6px; background: #0f766e; color: #fff; display: grid; place-items: center; font-weight: 900; flex: none; }
  .who { font-weight: 900; } .who .app { font-size: 10px; font-weight: 700; color: #616061; background: #e8e8e8; border-radius: 3px; padding: 1px 4px; margin: 0 6px; }
  .who .time { font-weight: 400; color: #616061; font-size: 12px; }
  .block { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-top: 10px; }
  .block.head { margin-top: 2px; }
  a { color: #1264a3; text-decoration: none; }
  .button { border: 1px solid #ccc; border-radius: 4px; padding: 3px 12px; font-weight: 700; font-size: 13px; white-space: nowrap; }
  .composer { position: fixed; left: 20px; right: 20px; bottom: 20px; border: 1px solid #bbb; border-radius: 8px; padding: 12px; color: #868686; }
</style></head><body>
  <div class="top"># logistica-sur-efetrack <small>Avisos de efetrack para Logística Sur</small></div>
  <div class="msg" data-digest>
    <div class="avatar">ef</div>
    <div>
      <div class="who">efetrack<span class="app">APP</span><span class="time">9:00 AM</span></div>
      ${blocks}
    </div>
  </div>
  <div class="composer">Message #logistica-sur-efetrack</div>
</body></html>`;
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, html);
  return file;
}
