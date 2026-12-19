// Charts read their numbers from the data table on the same page.
(function () {
  const table = document.querySelector("[data-source]");
  if (!table) return;
  const rows = [...table.querySelectorAll("tbody tr")].map((tr) => {
    const [label, ...nums] = [...tr.children].map((c) => c.textContent.trim());
    return { label, v: nums.map((n) => parseFloat(n.replace(/[,%]/g, ""))) };
  });

  function regression(points) {
    const n = points.length;
    const mx = points.reduce((s, p) => s + p[0], 0) / n;
    const my = points.reduce((s, p) => s + p[1], 0) / n;
    const m = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) /
      points.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
    return (x) => my + m * (x - mx);
  }
  const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
  const path = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  const text = (x, y, s, anchor = "start", cls = "") =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${s}</text>`;
  const gridY = (ticks, y, x0, x1, fmt) => ticks.map((t) =>
    `<line class="grid" x1="${x0}" x2="${x1}" y1="${y(t)}" y2="${y(t)}"/>` +
    text(x0 - 8, y(t) + 4, fmt(t), "end")).join("");
  const baseline = (x0, x1, y) => `<line class="axis" x1="${x0}" x2="${x1}" y1="${y}" y2="${y}"/>`;

  // draw(width) returns { height, svg, points: [{ x, y: [..], html }], cross, label }
  function mount(el, draw) {
    el.innerHTML = '<svg role="img" tabindex="0"></svg><div class="chart-tip" role="status" hidden></div>';
    const svg = el.querySelector("svg");
    const tip = el.querySelector(".chart-tip");
    let chart, active = -1;

    function render() {
      const w = Math.max(280, el.clientWidth);
      chart = draw(w);
      svg.setAttribute("viewBox", `0 0 ${w} ${chart.height}`);
      svg.setAttribute("aria-label", chart.label + " Use the left and right arrow keys to read each point.");
      svg.innerHTML = chart.svg + '<g class="hover"></g>';
      hide();
    }
    function show(i) {
      active = i;
      const p = chart.points[i];
      svg.querySelector(".hover").innerHTML =
        (chart.cross ? `<line class="cross" x1="${p.x}" x2="${p.x}" y1="${chart.cross[0]}" y2="${chart.cross[1]}"/>` : "") +
        p.y.map((y) => `<circle class="focus" cx="${p.x}" cy="${y}" r="6"/>`).join("");
      tip.innerHTML = p.html;
      tip.hidden = false;
      const left = p.x + 14 + tip.offsetWidth > el.clientWidth ? p.x - tip.offsetWidth - 14 : p.x + 14;
      tip.style.left = Math.max(0, left) + "px";
      tip.style.top = Math.max(0, p.y[0] - tip.offsetHeight - 12) + "px";
    }
    function hide() {
      active = -1;
      tip.hidden = true;
      const g = svg.querySelector(".hover");
      if (g) g.innerHTML = "";
    }
    function nearest(e) {
      const box = svg.getBoundingClientRect();
      const mx = e.clientX - box.left, my = e.clientY - box.top;
      let best = 0, dist = Infinity;
      chart.points.forEach((p, i) => {
        const d = chart.cross ? Math.abs(p.x - mx) : Math.hypot(p.x - mx, p.y[0] - my);
        if (d < dist) { dist = d; best = i; }
      });
      show(best);
    }
    svg.addEventListener("pointermove", nearest);
    svg.addEventListener("pointerdown", nearest);
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return hide();
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      show(GKS.clamp(active < 0 ? (step > 0 ? 0 : chart.points.length - 1) : active + step, 0, chart.points.length - 1));
    });
    let width = 0;
    new ResizeObserver(() => {
      if (el.clientWidth !== width) { width = el.clientWidth; render(); }
    }).observe(el);
    return render;
  }

  /* Google: searches per year, normal and log scale */
  const google = document.querySelector('[data-chart="google"]');
  if (google) {
    let log = false;
    const years = rows.map((r) => +r.label);
    const fit = regression(rows.map((r, i) => [years[i], Math.log(r.v[0])]));
    const render = mount(google, (w) => {
      const h = w < 500 ? 320 : 400, L = 48, R = w - 48, T = 24, B = h - 34;
      const x = scale(2000, 2012, L + 8, R);
      const raw = log ? scale(Math.log(10), Math.log(2500), B, T) : scale(0, 1500, B, T);
      const y = (v) => raw(log ? Math.log(v) : v);
      const ticks = log ? [10, 100, 1000] : [0, 500, 1000, 1500];
      const curve = [];
      for (let t = 2000; t <= 2012.001; t += 0.1) {
        const v = Math.exp(fit(t));
        if (log || v <= 1500) curve.push([x(t), y(v)]);
      }
      const tag = log ? [x(2004) + 12, y(Math.exp(fit(2004))) + 22, "start"] : [x(2010.2), y(1300), "end"];
      const last = rows[rows.length - 1];
      return {
        height: h,
        label: `Google searches per year, 2000 to 2012, ${log ? "log" : "normal"} scale.`,
        cross: [T, B],
        points: rows.map((r, i) => ({
          x: x(years[i]), y: [y(r.v[0])],
          html: `<b>${r.label}</b><br>${r.v[0].toLocaleString("en")} billion searches`,
        })),
        svg: gridY(ticks, y, L, R, (t) => t.toLocaleString("en")) + baseline(L, R, B) +
          years.filter((t) => t % (w < 500 ? 4 : 2) === 0).map((t) => text(x(t), h - 10, t, "middle")).join("") +
          `<path class="fit" d="${path(curve)}"/>` +
          text(tag[0], tag[1], "Fitted trend", tag[2], "label") +
          rows.map((r, i) => `<circle class="dot" cx="${x(years[i])}" cy="${y(r.v[0])}" r="5"/>`).join("") +
          text(x(2012) + 10, y(last.v[0]) + 4, last.v[0].toLocaleString("en"), "start", "label"),
      };
    });
    const sw = document.querySelector("[data-scale-switch]");
    sw.hidden = false;
    sw.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      log = b.dataset.scale === "log";
      sw.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      render();
    });
  }

  /* Turkey: two stacked panels that share one time axis */
  const time = document.querySelector('[data-chart="turkey-time"]');
  if (time) {
    // 2023 Q4 is missing, so place quarters by date and break the line there.
    const when = rows.map((r) => +r.label.slice(0, 4) + (+r.label.slice(6) - 1) / 4);
    mount(time, (w) => {
      const L = 46, R = w - 52, a = [40, 190], b = [268, 438], h = 472;
      const x = scale(2014, 2024.75, L + 6, R);
      const y1 = scale(0, 50, a[1], a[0]), y2 = scale(0, 40, b[1], b[0]);
      const runs = [];
      rows.forEach((r, i) => {
        if (i === 0 || when[i] - when[i - 1] > 0.3) runs.push([]);
        runs[runs.length - 1].push(i);
      });
      const series = (k, y, cls, value) => {
        const last = rows.length - 1, end = [x(when[last]), y(rows[last].v[k])];
        return runs.map((run) => {
          const d = path(run.map((i) => [x(when[i]), y(rows[i].v[k])]));
          return `<path class="area ${cls}" d="${d}L${x(when[run[run.length - 1]])},${y(0)}L${x(when[run[0]])},${y(0)}Z"/>` +
            `<path class="line ${cls}" d="${d}"/>`;
        }).join("") + `<circle class="dot ${cls}" cx="${end[0]}" cy="${end[1]}" r="5"/>` +
          text(end[0] + 10, end[1] + 4, value, "start", "label");
      };
      const gap = ([top, bottom]) =>
        `<rect class="gap" x="${x(2023.5)}" y="${top}" width="${x(2024) - x(2023.5)}" height="${bottom - top}"/>`;
      const years = [2014, 2016, 2018, 2020, 2022, 2024].filter((t) => w > 500 || t % 4 === 0);
      return {
        height: h,
        label: "Turkey policy rate and USD/TRY exchange rate by quarter, 2014 to 2024.",
        cross: [a[0], b[1]],
        points: rows.map((r, i) => ({
          x: x(when[i]), y: [y1(r.v[0]), y2(r.v[1])],
          html: `<b>${r.label}</b><br>Policy rate ${r.v[0]}%<br>1 USD = ${r.v[1].toFixed(2)} TRY`,
        })),
        svg: text(0, 14, "Policy rate", "start", "label") + gap(a) + gridY([0, 25, 50], y1, L, R, (t) => t + "%") +
          baseline(L, R, a[1]) + series(0, y1, "alt", "50%") +
          text(0, 242, "Turkish lira for 1 US dollar", "start", "label") + gap(b) + gridY([0, 20, 40], y2, L, R, String) +
          baseline(L, R, b[1]) + series(1, y2, "", "35.14") +
          years.map((t) => text(x(t), h - 8, t, "middle")).join(""),
      };
    });
  }

  const scatter = document.querySelector('[data-chart="turkey-scatter"]');
  if (scatter) {
    const fit = regression(rows.map((r) => r.v));
    mount(scatter, (w) => {
      const h = w < 500 ? 350 : 430, L = 34, R = w - 14, T = 40, B = h - 56;
      const x = scale(0, 52, L, R), y = scale(0, 40, B, T);
      return {
        height: h,
        label: "Policy rate against USD/TRY for 43 quarters, with a rising regression line.",
        points: rows.map((r) => ({
          x: x(r.v[0]), y: [y(r.v[1])],
          html: `<b>${r.label}</b><br>Policy rate ${r.v[0]}%<br>1 USD = ${r.v[1].toFixed(2)} TRY`,
        })),
        svg: text(0, 14, "Turkish lira for 1 US dollar", "start", "label") +
          gridY([0, 10, 20, 30, 40], y, L, R, String) + baseline(L, R, B) +
          [0, 10, 20, 30, 40, 50].map((t) => text(x(t), B + 20, t + "%", "middle")).join("") +
          text(R, h - 8, "Policy rate", "end", "label") +
          `<path class="fit" d="${path([[x(5), y(fit(5))], [x(52), y(fit(52))]])}"/>` +
          rows.map((r) => `<circle class="dot many" cx="${x(r.v[0])}" cy="${y(r.v[1])}" r="6"/>`).join("") +
          text(x(50) - 14, y(35), "All of 2024", "end", "label"),
      };
    });
  }
})();
