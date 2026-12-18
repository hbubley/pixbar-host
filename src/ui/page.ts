export const PAGE = /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pixbar Host</title>
<style>
  :root { --bg:#0f1115; --card:#181b22; --line:#262a33; --field:#11141a; --text:#e8eaed; --muted:#8a919e; --on:#2ecc71; --err:#ff6b6b; }
  @media (prefers-color-scheme: light) {
    :root { --bg:#f5f6f8; --card:#fff; --line:#e3e5e9; --field:#f7f8fa; --text:#15171c; --muted:#6b7280; }
  }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.4 system-ui,-apple-system,sans-serif; background:var(--bg); color:var(--text); }
  main { max-width:560px; margin:0 auto; padding:24px 16px 48px; }
  header { display:flex; align-items:baseline; justify-content:space-between; margin-bottom:16px; }
  h1 { font-size:20px; margin:0; letter-spacing:.02em; }
  .pill { font-size:12px; color:var(--muted); border:1px solid var(--line); border-radius:99px; padding:2px 10px; }
  .app { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:14px 16px; margin-bottom:10px; }
  .row { display:flex; align-items:center; gap:12px; }
  .info { flex:1; min-width:0; }
  .name { font-weight:600; }
  .desc, .meta { font-size:13px; color:var(--muted); }
  .meta.err { color:var(--err); }
  .dot { width:8px; height:8px; border-radius:50%; background:var(--line); flex:none; }
  .dot.on { background:var(--on); box-shadow:0 0 8px var(--on); }
  .switch { position:relative; width:48px; height:28px; flex:none; }
  .switch input { opacity:0; width:0; height:0; }
  .track { position:absolute; inset:0; background:var(--line); border-radius:99px; transition:.2s; cursor:pointer; }
  .track::before { content:""; position:absolute; width:22px; height:22px; left:3px; top:3px; background:#fff;
                   border-radius:50%; transition:.2s; }
  input:checked + .track { background:var(--on); }
  input:checked + .track::before { transform:translateX(20px); }
  input:disabled + .track { opacity:.5; cursor:wait; }
  .settings { display:grid; gap:10px; margin:12px 0 0 20px; padding-top:12px; border-top:1px solid var(--line); }
  .field { display:flex; align-items:center; justify-content:space-between; gap:12px; font-size:14px; }
  .field span { color:var(--muted); }
  .field select, .field input[type=text] { flex:1; max-width:62%; font:inherit; color:var(--text); background:var(--field);
    border:1px solid var(--line); border-radius:8px; padding:7px 10px; }
  .field input[type=checkbox] { width:18px; height:18px; accent-color:var(--on); }
  .field input[type=color] { width:56px; height:32px; padding:2px; border:1px solid var(--line); border-radius:8px;
    background:var(--field); cursor:pointer; }
  .section { font-size:12px; font-weight:600; letter-spacing:.06em; text-transform:uppercase; color:var(--muted);
    margin:8px 0 -2px; }
  .section:first-child { margin-top:0; }
  .checks { border:1px solid var(--line); border-radius:10px; background:var(--field); font-size:14px; }
  .checks summary { cursor:pointer; padding:8px 12px; display:flex; justify-content:space-between; gap:12px; }
  .checks summary small { color:var(--muted); }
  .checks .groups { display:grid; gap:12px; padding:4px 12px 12px; }
  .checks .group b { display:flex; align-items:center; justify-content:space-between; font-size:12px; font-weight:600;
    color:var(--muted); margin-bottom:4px; }
  .checks .group b button { font:inherit; font-weight:400; color:var(--muted); background:none; border:0; cursor:pointer;
    text-decoration:underline; padding:0; }
  .checks .opts { display:grid; grid-template-columns:repeat(auto-fill, minmax(170px, 1fr)); gap:4px 12px; }
  .checks label { display:flex; align-items:center; gap:8px; cursor:pointer; }
  .checks input { width:16px; height:16px; accent-color:var(--on); flex:none; }
  .preview { margin:12px 0 0 20px; background:#000; border-radius:10px; padding:10px; }
  .preview img { display:block; width:100%; aspect-ratio:52/16; image-rendering:pixelated; }
  .share { display:flex; align-items:center; gap:10px; margin:12px 0 0 20px; font-size:14px; }
  .share span { color:var(--muted); }
  .share .bar { flex:1; height:6px; border-radius:99px; background:var(--line); overflow:hidden; }
  .share .bar i { display:block; height:100%; background:var(--on); }
  .share input { width:64px; font:inherit; color:var(--text); background:var(--field); border:1px solid var(--line);
    border-radius:8px; padding:5px 8px; text-align:right; }
  .share small { color:var(--muted); min-width:92px; text-align:right; font-variant-numeric:tabular-nums; }
  .saving { opacity:.5; pointer-events:none; }
  .empty { color:var(--muted); text-align:center; padding:40px 0; }
</style>
</head>
<body>
<main>
  <header><h1>Pixbar apps</h1><span class="pill" id="driver">…</span></header>
  <div id="list"><p class="empty">Loading…</p></div>
</main>
<script>
const list = document.getElementById("list");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const ago = (iso) => {
  if (!iso) return "never";
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? s + "s ago" : Math.round(s / 60) + "m ago";
};

// Checklists that are expanded, so the 5-second refresh doesn't fold them back up.
const openLists = new Set();

function checklist(app, f, attrs) {
  const v = Array.isArray(app.values[f.key]) ? app.values[f.key] : [];
  const on = (o) => (f.invert ? !v.includes(o.value) : v.includes(o.value));
  const all = f.groups.flatMap((g) => g.options);
  const id = app.id + ":" + f.key;
  return \`<details class="checks" data-list="\${esc(id)}" \${openLists.has(id) ? "open" : ""}>
      <summary><span>\${esc(f.label)}</span><small>\${all.filter(on).length} of \${all.length} on</small></summary>
      <div class="groups">\${f.groups.map((g) => \`
        <div class="group">
          <b>\${esc(g.label)} <span><button type="button" data-all="1">all</button> · <button type="button" data-all="0">none</button></span></b>
          <div class="opts">\${g.options.map((o) => \`
            <label><input type="checkbox" \${attrs} data-invert="\${f.invert ? 1 : 0}" value="\${esc(o.value)}" \${on(o) ? "checked" : ""}>\${esc(o.label)}</label>\`).join("")}
          </div>
        </div>\`).join("")}
      </div>
    </details>\`;
}

function field(app, f) {
  const v = app.values[f.key];
  const attrs = \`data-app="\${esc(app.id)}" data-key="\${esc(f.key)}" data-type="\${f.type}"\`;
  let control;
  if (f.type === "checklist") return checklist(app, f, attrs);
  if (f.type === "color") {
    control = \`<input type="color" \${attrs} value="\${esc(v)}">\`;
  } else if (f.type === "select") {
    control = \`<select \${attrs}>\${f.options.map((o) =>
      \`<option value="\${esc(o.value)}" \${o.value === v ? "selected" : ""}>\${esc(o.label)}</option>\`).join("")}</select>\`;
  } else if (f.type === "boolean") {
    control = \`<input type="checkbox" \${attrs} \${v ? "checked" : ""}>\`;
  } else {
    control = \`<input type="text" \${attrs} value="\${esc(v)}" placeholder="\${esc(f.placeholder)}">\`;
  }
  return \`<label class="field"><span>\${esc(f.label)}</span>\${control}</label>\`;
}

let cycle = 120;
function share(a) {
  const pct = a.effectiveShare;
  const secs = Math.round((cycle * pct) / 100);
  return \`<label class="share" title="Leave blank to split what's left evenly with the other auto apps">
      <span>Screen time</span>
      <span class="bar"><i style="width:\${pct.toFixed(1)}%"></i></span>
      <input type="number" min="0" max="100" step="1" inputmode="numeric" placeholder="auto"
        data-share="\${esc(a.id)}" value="\${a.share ?? ""}">%
      <small>\${a.share === undefined ? "auto · " : ""}\${secs}s / \${Math.round(cycle / 60)} min</small>
    </label>\`;
}

function card(a) {
  return \`
    <div class="app">
      <div class="row">
        <span class="dot \${a.running ? "on" : ""}" title="\${a.running ? "running" : "stopped"}"></span>
        <div class="info">
          <div class="name">\${esc(a.name)}</div>
          \${a.description ? \`<div class="desc">\${esc(a.description)}</div>\` : ""}
          \${a.lastError
            ? \`<div class="meta err">⚠ \${esc(a.lastError)}</div>\`
            : \`<div class="meta">every \${a.intervalSeconds}s · last update \${a.enabled ? ago(a.lastRender) : "—"}</div>\`}
        </div>
        <label class="switch" aria-label="Toggle \${esc(a.name)}">
          <input type="checkbox" data-toggle="\${esc(a.id)}" \${a.enabled ? "checked" : ""}>
          <span class="track"></span>
        </label>
      </div>
      \${a.enabled ? share(a) : ""}
      \${a.enabled && a.preview ? \`<div class="preview" data-preview="\${esc(a.id)}"></div>\` : ""}
      \${a.settings.length ? \`<div class="settings">\${settings(a)}</div>\` : ""}
    </div>\`;
}

function settings(a) {
  let section;
  return a.settings.map((f) => {
    const head = f.section && f.section !== section ? \`<div class="section">\${esc(f.section)}</div>\` : "";
    section = f.section;
    return head + field(a, f);
  }).join("");
}

// Reuse preview images across refreshes so animations don't restart every 5 seconds.
const previews = new Map();
function placePreviews(apps) {
  for (const a of apps) {
    const slot = list.querySelector(\`[data-preview="\${CSS.escape(a.id)}"]\`);
    if (!slot) continue;
    let img = previews.get(a.id);
    if (!img || img.dataset.src !== a.preview) {
      img = new Image();
      img.alt = a.name + " on the clock";
      img.src = img.dataset.src = a.preview;
      previews.set(a.id, img);
    }
    slot.appendChild(img);
  }
}

async function load() {
  // Don't redraw under someone's fingers while they edit a field.
  const el = document.activeElement;
  if (el && list.contains(el) && el.matches("select, input[type=text], input[type=number], input[type=color]")) return;
  const data = await (await fetch("/api/apps")).json();
  document.getElementById("driver").textContent = "driver: " + data.driver;
  cycle = data.cycleSeconds || 120;
  list.innerHTML = data.apps.length ? data.apps.map(card).join("") : '<p class="empty">No apps in src/apps yet.</p>';
  placePreviews(data.apps);
}

async function post(url, body, el) {
  el.closest(".app").classList.add("saving");
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error((await res.json()).error);
  } catch (err) {
    alert("Couldn't save: " + err.message);
  }
  el.blur();
  await load();
}

list.addEventListener("change", (e) => {
  const el = e.target;
  if (el.dataset.toggle) return post("/api/apps/" + el.dataset.toggle, { enabled: el.checked }, el);
  if (el.dataset.share !== undefined) {
    const v = el.value.trim();
    return post("/api/apps/" + el.dataset.share + "/share", { share: v === "" ? null : Number(v) }, el);
  }
  if (el.dataset.type === "checklist") return saveChecklist(el);
  if (el.dataset.key) {
    const value = el.dataset.type === "boolean" ? el.checked : el.value;
    return post("/api/apps/" + el.dataset.app + "/settings", { [el.dataset.key]: value }, el);
  }
});
/** Save a checklist: the ticked values, or with invert the unticked ones. */
function saveChecklist(el) {
  const box = el.closest(".checks");
  const boxes = [...box.querySelectorAll("input[type=checkbox]")];
  const invert = el.dataset.invert === "1";
  const value = boxes.filter((b) => b.checked !== invert).map((b) => b.value);
  return post("/api/apps/" + el.dataset.app + "/settings", { [el.dataset.key]: value }, el);
}
list.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-all]");
  if (!btn) return;
  const boxes = [...btn.closest(".group").querySelectorAll("input[type=checkbox]")];
  boxes.forEach((b) => (b.checked = btn.dataset.all === "1"));
  if (boxes.length) saveChecklist(boxes[0]);
});
list.addEventListener("toggle", (e) => {
  const d = e.target;
  if (!d.dataset || !d.dataset.list) return;
  if (d.open) openLists.add(d.dataset.list);
  else openLists.delete(d.dataset.list);
}, true);
list.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("input[type=text], input[type=number]")) e.target.blur();
});

load();
setInterval(load, 5000);
</script>
</body>
</html>`;
