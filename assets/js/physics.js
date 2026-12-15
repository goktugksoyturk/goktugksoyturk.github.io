(function () {
  const stage = document.querySelector(".folders-stage");
  if (!stage || typeof Matter === "undefined") return;

  const folders = Array.from(stage.querySelectorAll(".folder"));
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = matchMedia("(min-width: 760px) and (pointer: fine)");
  const { Engine, Composite, Bodies, Body } = Matter;
  const engine = Engine.create({ gravity: { x: 0, y: 0 } });
  const maxSpeed = 16;
  const timeStep = 1000 / 60;
  let items = [];
  let frame = 0;
  let lastTime = 0;
  let drag;

  function keepInside(item, x, y) {
    return {
      x: GKS.clamp(x, item.width / 2 + 7, stage.clientWidth - item.width / 2 - 7),
      y: GKS.clamp(y, item.height / 2 + 17, stage.clientHeight - item.height / 2 - 9),
    };
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    if (drag) drag.folder.classList.remove("dragging");
    drag = null;
    folders.forEach((folder) => { folder.style.transform = ""; });
    Composite.clear(engine.world, false);
    items = [];
    const active = mouse.matches && !motion.matches;
    stage.classList.toggle("folders-stage--interactive", active);
    if (!active) return;

    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const wall = 96;
    const wallOptions = { isStatic: true, restitution: 0.6 };
    const walls = [
      Bodies.rectangle(width / 2, -wall / 2, width + wall * 2, wall, wallOptions),
      Bodies.rectangle(width / 2, height + wall / 2, width + wall * 2, wall, wallOptions),
      Bodies.rectangle(-wall / 2, height / 2, wall, height + wall * 2, wallOptions),
      Bodies.rectangle(width + wall / 2, height / 2, wall, height + wall * 2, wallOptions),
    ];

    items = folders.map((folder) => {
      const width = folder.offsetWidth;
      const height = folder.offsetHeight;
      const x = folder.offsetLeft + width / 2;
      const y = folder.offsetTop + height / 2;
      const body = Bodies.rectangle(x, y, width, height, {
        chamfer: { radius: 7 },
        restitution: 0.65,
        frictionAir: 0.05,
      });
      return { folder, body, width, height, x, y };
    });
    Composite.add(engine.world, [...walls, ...items.map(({ body }) => body)]);
  }

  function render(item) {
    const { body, folder, x, y } = item;
    folder.style.transform = `translate3d(${body.position.x - x}px, ${body.position.y - y}px, 0) rotate(${body.angle}rad)`;
  }

  function tick(now) {
    frame = 0;
    Engine.update(engine, lastTime ? GKS.clamp(now - lastTime, 1, timeStep * 1.5) : timeStep);
    lastTime = now;
    let moving = false;
    for (const item of items) {
      const { body } = item;
      const position = keepInside(item, body.position.x, body.position.y);
      if (position.x !== body.position.x || position.y !== body.position.y) {
        const { x, y } = body.velocity;
        const hitSide = position.x !== body.position.x;
        const hitEdge = position.y !== body.position.y;
        Body.setPosition(body, position);
        Body.setVelocity(body, {
          x: hitSide ? -x * 0.5 : x,
          y: hitEdge ? -y * 0.5 : y,
        });
      }
      render(item);
      moving ||= body.speed > 0.08 || Math.abs(body.angularVelocity) > 0.002;
    }
    if (moving) frame = requestAnimationFrame(tick);
    else lastTime = 0;
  }

  folders.forEach((folder, index) => {
    let suppressClick = false;
    folder.addEventListener("pointerdown", (event) => {
      suppressClick = false;
      if (!items[index] || drag || event.pointerType !== "mouse" || event.button !== 0 ||
          event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      drag = {
        folder, item: items[index], id: event.pointerId,
        x: event.clientX, y: event.clientY, moved: false,
      };
    });

    folder.addEventListener("pointermove", (event) => {
      if (drag?.folder !== folder || drag.id !== event.pointerId) return;
      const { item } = drag;
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
        const rect = stage.getBoundingClientRect();
        drag.offsetX = drag.x - rect.left - item.body.position.x;
        drag.offsetY = drag.y - rect.top - item.body.position.y;
        drag.moved = true;
        folder.setPointerCapture(event.pointerId);
        folder.classList.add("dragging");
      }

      const rect = stage.getBoundingClientRect();
      const position = keepInside(item, event.clientX - rect.left - drag.offsetX, event.clientY - rect.top - drag.offsetY);
      const vx = GKS.clamp(position.x - item.body.position.x, -maxSpeed, maxSpeed);
      const vy = GKS.clamp(position.y - item.body.position.y, -maxSpeed, maxSpeed);
      Body.setPosition(item.body, position);
      Body.setVelocity(item.body, { x: 0, y: 0 });
      Body.setAngularVelocity(item.body, 0);
      drag.velocity = { x: vx, y: vy };
      drag.lastMove = performance.now();
      render(item);
      if (!frame) frame = requestAnimationFrame(tick);
    });

    folder.addEventListener("click", (event) => {
      if (suppressClick && event.detail > 0) event.preventDefault();
      suppressClick = false;
    });
    folder.addEventListener("dragstart", (event) => {
      if (items[index]) event.preventDefault();
    });

    function finishPointer(event) {
      if (drag?.folder !== folder || drag.id !== event.pointerId) return;
      suppressClick = drag.moved;
      if (drag.moved && event.type === "pointerup" && performance.now() - drag.lastMove <= 100) {
        Body.setVelocity(drag.item.body, drag.velocity);
        if (!frame) frame = requestAnimationFrame(tick);
      }
      folder.classList.remove("dragging");
      drag = null;
    }
    folder.addEventListener("lostpointercapture", finishPointer);
    window.addEventListener("pointerup", finishPointer);
    window.addEventListener("pointercancel", finishPointer);
  });

  new ResizeObserver(reset).observe(stage);
  mouse.addEventListener("change", reset);
  motion.addEventListener("change", reset);
})();
