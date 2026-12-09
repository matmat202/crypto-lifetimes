/* Crypto Lifetimes page: draw the timeline from data.json with LL (life-logic.js). */
(function () {
  const $ = (id) => document.getElementById(id);
  const NS = "http://www.w3.org/2000/svg";
  const NOW = new Date().getFullYear();
  const FAM = ["hash", "password", "cipher", "random", "public-key", "protocol"];
  // Ordered by kind, the rows had no heading: nothing said where the hashes end and the ciphers begin.
  const FAM_LABEL = { hash: "Hashes", password: "Password hashing", cipher: "Ciphers", random: "Random number generators", "public-key": "Public key", protocol: "Protocols" };
  let data, order = "born", picked = null, found = null;  // found: the names a search matched, or null with no search

  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function sorted() {
    const A = [...data.algorithms];
    const born = (a) => LL.yr(a, "born");
    if (order === "family") A.sort((a, b) => FAM.indexOf(a.family) - FAM.indexOf(b.family) || born(a) - born(b));
    else A.sort((a, b) => born(a) - born(b) || a.name.localeCompare(b.name));
    return A;
  }

  function draw() {
    const svg = $("chart");
    svg.textContent = "";
    const W = Math.max(320, svg.clientWidth || 900), narrow = W < 560;
    const LBL = narrow ? 92 : 168, R = 12, ROW = 24, TOP = 22;
    // The axis runs past today to the latest retirement already scheduled (2035 for RSA, ECC, DH).
    const ahead = Math.max(NOW, ...data.algorithms.map((a) => Math.max(LL.yr(a, "scheduled") ?? NOW, LL.yr(a, "phaseout") ?? NOW)));
    const y0 = 1975, y1 = ahead + 1, x = (y) => LBL + (y - y0) / (y1 - y0) * (W - LBL - R);
    const A = sorted();
    // One slot per row, plus a heading slot before each family when ordered by kind.
    const slots = [];
    A.forEach((a, i) => { if (order === "family" && (!i || A[i - 1].family !== a.family)) slots.push({ head: a.family }); slots.push({ a }); });
    const H = TOP + slots.length * ROW + 6;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("height", H);
    const ax = el("g", { class: "axis" }, svg);
    for (let y = 1980; y <= ahead; y += narrow ? 10 : 5) {
      el("line", { x1: x(y), x2: x(y), y1: TOP - 4, y2: H }, ax);
      el("text", { x: x(y), y: 12, "text-anchor": "middle" }, ax).textContent = y;
    }
    el("line", { class: "now", x1: x(NOW), x2: x(NOW), y1: TOP - 4, y2: H }, svg);
    slots.forEach(({ a, head }, i) => {
      const cy = TOP + i * ROW + ROW / 2;
      if (head) {
        const n = A.filter((b) => b.family === head).length;
        el("text", { class: "grp", "data-family": head, x: 4, y: cy + 6 }, svg).textContent = `${FAM_LABEL[head]} · ${n}`;
        return;
      }
      const g = el("g", { class: "row" + (picked === a.name ? " on" : "") + (found && !found.has(a.name) ? " dim" : ""), tabindex: 0, role: "button", "data-name": a.name, "data-family": a.family, "aria-label": a.name + ", " + LL.status(a) }, svg);
      el("rect", { class: "hl", x: 0, y: cy - ROW / 2, width: W, height: ROW, fill: "transparent", rx: 3 }, g);
      el("text", { class: "lbl", x: LBL - 8, y: cy + 4, "text-anchor": "end" }, g).textContent = narrow ? a.short : a.name;
      const segs = LL.segments(a, NOW);
      for (const s of segs)
        el("rect", { class: "seg s-" + s.state, "data-state": s.state, x: x(s.from), y: cy - 4, width: Math.max(2, x(s.to) - x(s.from)), height: 8, rx: 1.5 }, g);
      const end = segs[segs.length - 1].to;
      const retired = LL.yr(a, "retired") != null;
      if (a.never_standard) el("circle", { class: "fell s-broken", cx: x(end), cy, r: 4 }, g);
      if (retired) el("line", { class: "cap", x1: x(end), x2: x(end), y1: cy - 7, y2: cy + 7 }, g);
      // A retirement already set for a future year: a dashed stretch from today to an open cap.
      const due = LL.yr(a, "scheduled");
      if (due != null && !retired && !a.never_standard) {
        g.setAttribute("data-scheduled", due);
        el("line", { class: "ahead", x1: x(end), x2: x(due), y1: cy, y2: cy }, g);
        el("line", { class: "duecap", x1: x(due), x2: x(due), y1: cy - 7, y2: cy + 7 }, g);
      }
      // Attacks that came after retirement (SHA-1, SHA-0, Triple DES...) hang off a dotted line.
      const late = a.events.filter((e) => e.year > end && (e.kind === "weak" || e.kind === "broken"));
      if (late.length) {
        const last = Math.max(...late.map((e) => e.year));
        el("line", { class: "after", x1: x(end), x2: x(last), y1: cy, y2: cy }, g);
        for (const e of late) el("circle", { class: "late " + (e.kind === "broken" ? "s-broken" : "s-weakened"), cx: x(e.year), cy, r: 3.5 }, g);
      }
      // A retired row whose remaining uses already have an end date (SHA-1 by 2030): a faint
      // dashed stretch from where its line stops to an open cap.
      const po = LL.phaseout(a, NOW);
      if (po) {
        g.setAttribute("data-phaseout", po.to);
        el("line", { class: "phase", x1: x(po.from), x2: x(po.to), y1: cy, y2: cy }, g);
        el("line", { class: "duecap", x1: x(po.to), x2: x(po.to), y1: cy - 7, y2: cy + 7 }, g);
      }
      g.addEventListener("click", () => pick(a.name, true));
      g.addEventListener("keydown", (k) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); pick(a.name, true); } });
    });
  }

  // A row's address in the URL (#sha-1, #ml-kem-kyber), so one algorithm's card can be shared.
  const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // The card sits under a chart taller than a phone screen: a tap on a top row changed
  // nothing you could see. Bring whatever was just opened or tapped into view.
  const reveal = (node) => {
    const r = node.getBoundingClientRect();
    if (r.top >= 0 && r.top < innerHeight - 80) return;
    node.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const KIND = { born: "born", weak: "weakened", broken: "broken", retired: "retired", scheduled: "to retire", phaseout: "phased out" };
  function pick(name, show) {
    picked = name;
    const a = data.algorithms.find((x) => x.name === name);
    const evs = [...a.events].sort((p, q) => p.year - q.year);
    $("detail").innerHTML = `<h3>${esc(a.name)}</h3><p class="fam">${esc(a.family)} · ${esc(LL.status(a))}${LL.yr(a, "retired") == null && !a.never_standard ? " · still in use" : ""}${LL.yr(a, "scheduled") != null && LL.yr(a, "retired") == null ? ", disallowed after " + LL.yr(a, "scheduled") : ""}${LL.yr(a, "phaseout") != null && LL.yr(a, "retired") != null ? ", every remaining use to end by " + LL.yr(a, "phaseout") : ""}</p><ol>` +
      evs.map((e) => `<li data-kind="${e.kind}"><b>${e.year}</b><span class="k">${KIND[e.kind]}</span>${esc(e.what)}<q><a href="${esc(e.url)}" rel="noopener">${esc(e.quote)}</a></q></li>`).join("") +
      `</ol>${a.note ? `<p class="note">${esc(a.note)}</p>` : ""}` +
      `<p class="back"><button type="button" id="to-chart">↑ back to the chart</button> <a href="#${slug(name)}" id="share">link to ${esc(a.short)}</a></p>`;
    document.querySelectorAll("#chart .row").forEach((r) => r.classList.toggle("on", r.dataset.name === name));
    $("to-chart").onclick = () => { const r = document.querySelector(`#chart .row[data-name="${CSS.escape(name)}"]`); if (r) { r.scrollIntoView({ block: "center" }); r.focus({ preventScroll: true }); } };
    history.replaceState(null, "", "#" + slug(name));
    if (show) reveal($("detail"));
  }
  function fromHash() {
    const a = data.algorithms.find((x) => "#" + slug(x.name) === location.hash);
    if (a) pick(a.name, true);
  }

  // Hunting one row in 42 on a phone meant scrolling a chart taller than the screen, and the
  // name you know may not be the row's (SHA-256 is a SHA-2). Matches become buttons right
  // under the box, and every other row fades.
  function search() {
    const q = $("find").value, all = LL.find(data.algorithms, q), hits = all.slice(0, 8);
    found = q.trim() ? new Set(all.map((h) => h.name)) : null;
    const box = $("hits");
    if (!found) box.textContent = "";
    else if (!hits.length) box.innerHTML = `<span class="none">Nothing on the chart matches “${esc(q.trim())}”. Its ${data.algorithms.length} rows are the algorithms whose every date could be quoted from a source.</span>`;
    else {
      box.innerHTML = hits.map((h) => `<button type="button" data-name="${esc(h.name)}">${esc(h.name)}${h.via ? ` <span class="via">· ${esc(h.via)}</span>` : ""}</button>`).join("") +
        (found.size > hits.length ? `<span class="more">and ${found.size - hits.length} more in the chart below</span>` : "");
      box.querySelectorAll("button").forEach((b) => (b.onclick = () => pick(b.dataset.name, true)));
    }
    document.querySelectorAll("#chart .row").forEach((r) => r.classList.toggle("dim", !!found && !found.has(r.dataset.name)));
    return hits;
  }

  function setOrder(o) {
    order = o;
    $("by-born").setAttribute("aria-pressed", o === "born");
    $("by-family").setAttribute("aria-pressed", o === "family");
    draw();
  }

  fetch("data.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
    data = d;
    const s = LL.stats(d, NOW);
    $("headline").textContent = LL.headline(s);
    $("lede").textContent = LL.lede(s);
    $("by-born").onclick = () => setOrder("born");
    $("by-family").onclick = () => setOrder("family");
    $("find").addEventListener("input", search);
    // Enter opens the best match, and the phone's keyboard goes away so the card can be read.
    $("find-form").addEventListener("submit", (e) => { e.preventDefault(); const h = search(); if (h.length) { $("find").blur(); pick(h[0].name, true); } });
    draw();
    fromHash();
    addEventListener("hashchange", fromHash);
    let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(draw, 120); });
  }).catch(() => {
    $("headline").innerHTML = '<span class="err">Could not load the data. Try reloading.</span>';
  });
})();
