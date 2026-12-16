(() => {
  let live = {},
    draft = {},
    active = false,
    preview = false,
    selected = "",
    nodes = new Map(),
    undo = [],
    redo = [],
    dirty = false,
    base = new WeakMap();
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const call = (a, b) => api(a, b);
  const selector =
    ".room-bg,.room-title,.room-person,.room-pet,.furniture,.door,.scene-icon,.room-edit,.room-name,.landscape,.road,.walker,.encounter,.speech,.dialogue,.kana-pair,.lesson-strip p,.choices button,.dialogue button,.return-home,.grid section,.hero-picker>div,.pager,.login-art,#auth,.scene-controls button,.scene-controls a";
  window.roomBounds = (key = "home:movement-bounds") =>
    zone(active ? draft : live, key);
  function register() {
    nodes.clear();
    let counts = {};
    document.querySelectorAll(selector).forEach((el) => {
      let type = el.classList[0] || el.tagName.toLowerCase();
      let n = (counts[type] = (counts[type] || 0) + 1);
      let id =
        page +
        ":" +
        (el.closest(".scene-overlay") ? overlay || "base" : "base") +
        ":" +
        type +
        ":" +
        n;
      if (el.dataset.uid) id = page + ":furniture:" + el.dataset.uid;
      nodes.set(id, el);
      if (!base.has(el))
        base.set(el, {
          transform: el.style.transform,
          opacity: el.style.opacity,
          zIndex: el.style.zIndex,
          visibility: el.style.visibility,
          fontSize: el.style.fontSize,
        });
    });
  }
  function apply() {
    document.querySelectorAll(".movement-bounds").forEach((el) => el.remove());
    for (const key of Object.keys(zoneDefaults)) {
      nodes.delete(key);
      if (active && !preview && page === "home") {
        let r = document.querySelector(".room-stage"),
          b = window.roomBounds(key);
        if (r) {
          let el = document.createElement("div");
          el.className = "movement-bounds";
          Object.assign(el.style, {
            left: b.x + "%",
            top: b.y + "%",
            width: b.sx + "%",
            height: b.sy + "%",
          });
          el.dataset.bound = "1";
          r.append(el);
          el.title = key;
          el.style.borderColor = key.includes("rug")
            ? "gold"
            : key.includes("pet")
              ? "lime"
              : "cyan";
          if (selected === key) el.classList.add("layout-selected");
          nodes.set(key, el);
        }
      }
    }
    for (const [id, el] of nodes) {
      if (id in zoneDefaults) continue;
      let o = (active ? draft : live)[id],
        b = base.get(el);
      Object.assign(el.style, b);
      el.classList.toggle(
        "layout-selected",
        active && !preview && id === selected,
      );
      if (!o) continue;
      el.style.transform = `translate(${o.x || 0}px,${o.y || 0}px) ${b.transform || ""} rotate(${o.rotation || 0}deg) scale(${o.sx ?? 1},${o.sy ?? 1})`;
      if (o.opacity !== undefined) el.style.opacity = o.opacity;
      if (o.z !== undefined) el.style.zIndex = o.z;
      if (o.visible === false)
        el.style.visibility = active && !preview ? "visible" : "hidden";
      if (o.fontSize) el.style.fontSize = o.fontSize + "px";
    }
  }
  function controls() {
    if (page === "index") return;
    let c = document.querySelector(".scene-controls");
    if (!c) {
      c = document.createElement("div");
      c.className = "scene-controls";
      document.body.append(c);
    }
    if (page === "admin") {
      c.innerHTML =
        '<a href="game.html">回小屋</a><button data-action="logout" data-args="{}">登出</button>';
      return;
    }
    c.innerHTML = `${["home", "world"].includes(page) ? `<button class="hero-select" data-hero="${String(S.look.hero) === "0" ? 0 : 1}" data-overlay="hero" title="選擇角色"><img fetchpriority="low" src="assets/hero-${String(S.look.hero) === "0" ? 0 : 1}-front" alt="選擇角色"></button>` : ""}<span class="coin-counter">${sceneIcon("coin", "小閃幣")}<b>${availableCoins().toLocaleString()} SSB</b></span><button data-action="logout" data-args="{}" title="登出">${sceneIcon("exit", "登出")}</button>`;
  }
  window.layoutRefresh = () => {
    controls();
    register();
    apply();
    if (active) panels();
  };
  function panels() {
    document.querySelectorAll(".layout-handle").forEach((x) => x.remove());
    document.querySelectorAll(".layout-panel").forEach((x) => x.remove());
    if (!active) return;
    let bar = document.createElement("div");
    bar.className = "layout-panel layout-tools";
    bar.innerHTML =
      '<button data-c="exit">離開</button><button data-c="undo">Undo</button><button data-c="redo">Redo</button><button data-c="preview">預覽</button><button data-c="save">儲存草稿</button><button data-c="publish">發布</button><button data-c="restore">版本還原</button><button data-c="export">匯出</button><button data-c="import">匯入</button><select id="layoutScene"><option>home</option><option>world</option><option>shop</option><option>character</option><option>admin</option></select>';
    document.body.append(bar);
    bar.querySelector("select").value = page;
    bar.querySelector("select").onchange = async (e) => {
      if (dirty && !confirm("未儲存草稿，仍要切換？")) return;
      const next = e.target.value;
      if (next === "admin") {
        location.href = "admin.html";
        return;
      }
      if (["home", "world"].includes(next)) switchScene(next);
      else {
        overlay = next;
        render();
      }
    };
    if (preview) return;
    let tree = document.createElement("div");
    tree.className = "layout-panel layout-tree";
    tree.textContent = "物件階層";
    for (let [id] of nodes) {
      let b = document.createElement("button");
      b.textContent = draft[id]?.name || id;
      b.onclick = () => {
        selected = id;
        apply();
        panels();
      };
      tree.append(b);
    }
    document.body.append(tree);
    let ins = document.createElement("div");
    ins.className = "layout-panel layout-inspector";
    ins.textContent = selected || "選取物件";
    if (selected) {
      let o = draft[selected] || {};
      for (let [k, def] of Object.entries(
        selected in zoneDefaults
          ? { ...zoneDefaults[selected], locked: false }
          : {
              name: "",
              x: 0,
              y: 0,
              sx: 1,
              sy: 1,
              rotation: 0,
              opacity: 1,
              z: 0,
              fontSize: 0,
              visible: true,
              locked: false,
            },
      )) {
        let l = document.createElement("label");
        l.textContent = k;
        let i = document.createElement("input");
        i.type =
          typeof def === "boolean"
            ? "checkbox"
            : typeof def === "number"
              ? "number"
              : "text";
        i.step = "any";
        if (i.type === "checkbox") i.checked = o[k] ?? def;
        else i.value = o[k] ?? def;
        i.disabled = !!o.locked && k !== "locked";
        i.onchange = () => {
          checkpoint();
          (draft[selected] ??= {})[k] =
            i.type === "checkbox"
              ? i.checked
              : i.type === "number"
                ? Number(i.value)
                : i.value;
          apply();
          panels();
        };
        l.append(i);
        ins.append(l);
      }
      let el = nodes.get(selected);
      if (el && !o.locked) {
        let h = document.createElement("span");
        h.className = "layout-handle";
        el.append(h);
      }
    }
    document.body.append(ins);
  }
  function checkpoint() {
    undo.push(clone(draft));
    redo = [];
    dirty = true;
  }
  async function command(c) {
    try {
      if (c === "exit") {
        if (dirty && !confirm("離開未儲存草稿？")) return;
        active = false;
        preview = false;
        dirty = false;
        window.layoutEditing = false;
        document.body.classList.remove("layout-active");
        render();
        return;
      }
      if (c === "undo" && undo.length) {
        redo.push(clone(draft));
        draft = undo.pop();
        dirty = true;
      }
      if (c === "redo" && redo.length) {
        undo.push(clone(draft));
        draft = redo.pop();
        dirty = true;
      }
      if (c === "preview") {
        preview = !preview;
        document.body.classList.toggle("layout-active", !preview);
      }
      if (c === "save") {
        await call("layoutDraft", { config: draft });
        dirty = false;
        $("#notice").textContent = "草稿已儲存";
      }
      if (c === "publish") {
        if (!confirm("確定發布目前場景設定？")) return;
        await call("layoutDraft", { config: draft });
        let d = await call("layoutPublish", { note: prompt("修改說明") || "" });
        live = d.live;
        dirty = false;
        $("#notice").textContent = "已發布";
      }
      if (c === "restore") {
        let d = await call("layoutRead");
        let v = prompt(
          "可還原版本：" + d.history.map((h) => h.version).join(", "),
        );
        if (v !== null) {
          d = await call("layoutRestore", { version: Number(v) });
          draft = d.draft;
          dirty = false;
        }
      }
      if (c === "export") {
        let a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(draft, null, 2)], {
            type: "application/json",
          }),
        );
        a.download = "layout.json";
        a.click();
        URL.revokeObjectURL(a.href);
      }
      if (c === "import") {
        let i = document.createElement("input");
        i.type = "file";
        i.accept = ".json";
        i.onchange = async () => {
          try {
            let config = JSON.parse(await i.files[0].text());
            await call("layoutDraft", { config });
            checkpoint();
            draft = config;
            dirty = false;
            apply();
            panels();
          } catch (e) {
            alert(e.message);
          }
        };
        i.click();
      }
      apply();
      panels();
    } catch (e) {
      alert(e.message);
    }
  }
  document.addEventListener(
    "click",
    (e) => {
      let c = e.target.closest("[data-c]");
      if (c) {
        e.preventDefault();
        e.stopImmediatePropagation();
        command(c.dataset.c);
      } else if (active && !preview && !e.target.closest(".layout-panel")) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  let drag;
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!active || preview || e.target.closest(".layout-panel")) return;
      let match = [...nodes]
        .reverse()
        .find(([id, el]) => el.contains(e.target));
      if (!match) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      selected = match[0];
      let o = draft[selected] || {};
      if (!o.locked) {
        checkpoint();
        if (selected in zoneDefaults) {
          let b = window.roomBounds(selected);
          o = { ...o, x: b.x, y: b.y, sx: b.sx / 10, sy: b.sy / 10 };
        }
        drag = {
          id: selected,
          x: e.clientX,
          y: e.clientY,
          o: clone(o),
          resize: e.target.classList.contains("layout-handle"),
          w: match[1].getBoundingClientRect().width,
          h: match[1].getBoundingClientRect().height,
        };
      }
      apply();
      panels();
    },
    true,
  );
  document.addEventListener(
    "pointermove",
    (e) => {
      if (!drag) return;
      let d = drag,
        o = (draft[d.id] ??= {});
      if (d.id in zoneDefaults) {
        let r = document.querySelector(".room-stage").getBoundingClientRect(),
          dx = ((e.clientX - d.x) / r.width) * 100,
          dy = ((e.clientY - d.y) / r.height) * 100;
        if (d.resize) {
          o.sx = Math.max(0.1, Math.min((100 - d.o.x) / 10, d.o.sx + dx / 10));
          o.sy = Math.max(0.1, Math.min((100 - d.o.y) / 10, d.o.sy + dy / 10));
          o.x = d.o.x;
          o.y = d.o.y;
        } else {
          o.x = Math.max(0, Math.min(100 - d.o.sx * 10, d.o.x + dx));
          o.y = Math.max(0, Math.min(100 - d.o.sy * 10, d.o.y + dy));
          o.sx = d.o.sx;
          o.sy = d.o.sy;
        }
        apply();
        return;
      }
      if (d.resize) {
        o.sx = Math.max(
          0.05,
          Math.min(10, (d.o.sx || 1) * (1 + (e.clientX - d.x) / d.w)),
        );
        o.sy = Math.max(
          0.05,
          Math.min(10, (d.o.sy || 1) * (1 + (e.clientY - d.y) / d.h)),
        );
      } else {
        o.x = (d.o.x || 0) + (e.clientX - d.x) / 0.68;
        o.y = (d.o.y || 0) + (e.clientY - d.y) / 0.68;
      }
      apply();
    },
    true,
  );
  document.addEventListener(
    "pointerup",
    () => {
      if (drag) {
        drag = null;
        panels();
      }
    },
    true,
  );
  async function start() {
    if (!S?.admin) return;
    let d = await call("layoutRead");
    draft = d.draft;
    live = d.live;
    active = true;
    window.layoutEditing = true;
    document.body.classList.add("layout-active");
    register();
    apply();
    panels();
  }
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey && e.shiftKey && e.code === "KeyE") {
        e.preventDefault();
        active ? command("exit") : start();
        return;
      }
      if (!active || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.ctrlKey && e.code === "KeyS") {
        e.preventDefault();
        command("save");
      }
      if (e.ctrlKey && e.code === "KeyZ") {
        e.preventDefault();
        command(e.shiftKey ? "redo" : "undo");
      }
      if (e.key === "Escape") {
        selected = "";
        apply();
        panels();
      }
      if (selected && !draft[selected]?.locked && e.key.startsWith("Arrow")) {
        e.preventDefault();
        checkpoint();
        let o = (draft[selected] ??= {}),
          n = e.shiftKey ? 10 : 1;
        o.x =
          (o.x || 0) +
          (e.key === "ArrowRight" ? n : e.key === "ArrowLeft" ? -n : 0);
        o.y =
          (o.y || 0) +
          (e.key === "ArrowDown" ? n : e.key === "ArrowUp" ? -n : 0);
        apply();
        panels();
      }
    },
    true,
  );
  window.addEventListener("beforeunload", (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  // 新版 state 帶回公開配置；舊後端才另外請求一次。
  window.loadInitialLayout = async (config) => {
    try {
      live = config ?? (await call("layoutLive")).live;
      window.layoutRefresh();
      if (new URLSearchParams(location.search).has("editor")) start();
    } catch (e) {
      if ($("#notice")) $("#notice").textContent = "場景設定載入失敗：" + e.message;
    }
  };
  // 按角色載入四方向圖集，下載期間使用原影格。
  const heroSheets = new Map();
  function heroSheet(hero) {
    if (!heroSheets.has(hero)) {
      const image = new Image();
      image.src = "assets/hero-hd-" + hero + ".png";
      heroSheets.set(hero, image);
    }
    return heroSheets.get(hero);
  }
  if (page === "index") return;
  const frames = new Map();
  function heroFrame(key) {
    if (!frames.has(key)) {
      const image = new Image();
      image.src = "assets/frame-" + key;
      frames.set(key, image);
    }
    return frames.get(key);
  }
  const warmed = new Set();
  function warmDirection(hero,row) {
    const key = hero + "-" + row;
    if (warmed.has(key)) return;
    warmed.add(key);
    const cols = hero ? 6 : 4;
    for (let col=0;col<cols;col++) heroFrame(key+"-"+col);
  }
  window.warmTravel = hero => {
    const sheet = heroSheet(hero);
    if (sheet.complete && sheet.naturalWidth) return;
    warmDirection(hero,1);
    warmDirection(hero,3);
  };
  window.warmHero = hero => {
    heroSheet(hero);
    warmDirection(hero, page === "home" ? 0 : facing === "left" ? 3 : 1);
  };
  function animate(t) {
    let w = document.querySelector(".walker,.room-person");
    if (w && S && (!active || preview)) {
      let i = Number(S.look.hero || 0),
        cols = i ? 6 : 4,
        row =
          page === "home"
            ? { front: 0, right: 1, back: 2, left: 3 }[roomFacing]
            : facing === "left"
              ? 3
              : 1,
        direction = walkDirection;
      const f = direction < 0 ? 0 : 1 + Math.floor(walkPhase * 12),
        key = [i, direction < 0 ? row : direction, f].join("-"),
        pose = f ? stridePose(i, direction, f - 1) : { row, col: 0 },
        sheet = heroSheet(i),
        hd = sheet.complete && sheet.naturalWidth === cols * 560 && sheet.naturalHeight === 3072,
        im = !hd && heroFrame([i, pose.row, pose.col].join("-"));
      if (!hd) {
        warmDirection(i,pose.row);
        if (page === "home" && roomX > 65) window.warmTravel(i);
        if (f && pose.row % 2) warmDirection(i,4-pose.row);
      }
      if (hd || (im?.complete && im.naturalWidth)) {
        let sp = w.querySelector(".sprite");
        if (!sp) {
          sp = document.createElement("span");
          sp.className = "sprite";
          w.append(sp);
        }

        if (sp.dataset.frame !== key || sp.dataset.hd !== String(hd)) {
          let frame = sp.firstElementChild;
          if (!frame) {
            frame = document.createElement("canvas");
            frame.width = 560;
            frame.height = 768;
            frame.style.cssText =
              "display:block;width:100%;height:100%;object-fit:contain;object-position:center bottom";
            sp.append(frame);
          }
          const ctx = frame.getContext("2d");
          ctx.clearRect(0, 0, 560, 768);
          if (f) drawStride(ctx, hd ? sheet : im, i, direction, f - 1, hd);
          else if (hd)
            ctx.drawImage(sheet, f * 560, row * 768, 560, 768, 0, 0, 560, 768);
          else ctx.drawImage(im, 0, 0, 560, 768);
          sp.dataset.hd = String(hd);
          sp.dataset.frame = key;
        }
        sp.style.width = "100%";

        let a = w.querySelector(".asset");
        if (a) a.style.display = "none";
      }
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
})();
