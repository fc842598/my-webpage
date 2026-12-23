// Guest storage is origin-specific. Ask the other official host only whether
// a guest archive exists. Never copy birth details, sessions or storage keys.
(() => {
  const www = "https://www.yuetianai.com";
  const root = "https://yuetianai.com";
  if (![www, root].includes(location.origin)) return;
  const other = location.origin === root ? www : root;
  const name = "wentian-guest-archive-present";
  function guestState() {
    try {
      if (localStorage.getItem("wentian-app-auth-session-v1")) return "account";
      const read = key => JSON.parse(localStorage.getItem(key + ":local-only") ?? localStorage.getItem(key) ?? "null");
      const list = read("wentian-app-archives-v1");
      if (Array.isArray(list) && list.some(item => item?.chartData && !["default-xie", "default-mingzhu"].includes(item.id))) return "saved";
      if (read("wentian-app-current-chart-v1")?.chartData) return "saved";
      return "empty";
    } catch { return "unavailable"; }
  }
  if (window.parent !== window) {
    if (location.pathname === "/pages/wentian-archive-check.html" && guestState() === "saved") {
      window.parent.postMessage(name, other);
    }
    return;
  }

  const original = new URL(location.href);
  if (original.pathname !== "/pages/wentian-app.html" || guestState() !== "empty") return;
  // Leave callbacks, pending sign-ins and active work on their original host.
  if (original.hash && !/^#screen-(1|5|26|27|31)$/.test(original.hash)) return;
  if ([...original.searchParams.keys()].some(key => !["lang", "view", "invite"].includes(key))) return;
  try {
    if (localStorage.getItem("wentian-app-auth-return-v1") || sessionStorage.getItem("wentian-app-chart-form-draft-v1")) return;
  } catch { return; }

  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.referrerPolicy = "no-referrer";
  frame.src = other + "/pages/wentian-archive-check.html";
  const stop = () => {
    window.removeEventListener("message", onResult);
    window.removeEventListener("pointerdown", stop, true);
    window.removeEventListener("keydown", stop, true);
    frame.remove();
    clearTimeout(timer);
  };
  function onResult(event) {
    if (event.origin !== other || event.source !== frame.contentWindow || event.data !== name) return;
    stop();
    if (guestState() !== "empty" || (location.hash !== original.hash && location.hash !== "#screen-1")) return;
    original.hostname = new URL(other).hostname;
    location.replace(original.href);
  }
  const timer = setTimeout(stop, 4000);
  window.addEventListener("message", onResult);
  window.addEventListener("pointerdown", stop, true);
  window.addEventListener("keydown", stop, true);
  document.body.append(frame);
})();
