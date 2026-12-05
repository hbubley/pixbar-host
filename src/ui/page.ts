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

function field(app, f) {
  const v = app.values[f.key];
  const attrs = \`data-app="\${esc(app.id)}" data-key="\${esc(f.key)}" data-type="\${f.type}"\`;
  let control;
  if (f.type === "select") {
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
      \${a.settings.length ? \`<div class="settings">\${a.settings.map((f) => field(a, f)).join("")}</div>\` : ""}
    </div>\`;
}

async function load() {
  // Don't redraw under someone's fingers while they edit a field.
  const el = document.activeElement;
  if (el && list.contains(el) && el.matches("select, input[type=text], input[type=number]")) return;
  const data = await (await fetch("/api/apps")).json();
  document.getElementById("driver").textContent = "driver: " + data.driver;
  cycle = data.cycleSeconds || 120;
  list.innerHTML = data.apps.length ? data.apps.map(card).join("") : '<p class="empty">No apps in src/apps yet.</p>';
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
  if (el.dataset.key) {
    const value = el.dataset.type === "boolean" ? el.checked : el.value;
    return post("/api/apps/" + el.dataset.app + "/settings", { [el.dataset.key]: value }, el);
  }
});
list.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("input[type=text], input[type=number]")) e.target.blur();
});

load();
setInterval(load, 5000);
</script>
</body>
</html>`;
