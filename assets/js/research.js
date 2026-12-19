(function () {
  const body = document.querySelector(".paper-body");
  const nav = document.querySelector(".site-nav");
  if (!body || !nav) return;

  const bar = document.createElement("div");
  bar.className = "reading-progress";
  bar.setAttribute("aria-hidden", "true");
  nav.appendChild(bar);

  const toc = document.querySelector(".paper-toc");
  if (toc && matchMedia("(max-width: 900px)").matches) toc.open = false;
  const links = toc ? [...toc.querySelectorAll("a")] : [];
  const heads = links.map((a) => document.getElementById(a.hash.slice(1)));

  let queued = false;
  function update() {
    queued = false;
    const box = body.getBoundingClientRect();
    const start = box.top + scrollY - nav.offsetHeight;
    const length = Math.max(1, box.height - innerHeight + nav.offsetHeight);
    bar.style.transform = `scaleX(${GKS.clamp((scrollY - start) / length, 0, 1)})`;

    let current = 0;
    heads.forEach((h, i) => {
      if (h && h.getBoundingClientRect().top < 170) current = i;
    });
    links.forEach((a, i) => {
      if (i === current) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
  }
  function queue() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }

  // A link to a collapsed section should open it.
  function openTarget() {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target && target.tagName === "DETAILS") target.open = true;
  }
  links.forEach((a) => a.addEventListener("click", () => {
    const target = document.getElementById(a.hash.slice(1));
    if (target && target.tagName === "DETAILS") target.open = true;
  }));
  addEventListener("hashchange", openTarget);
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  openTarget();
  update();
})();
