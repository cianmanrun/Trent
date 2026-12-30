// Loaded before the original module. Preserve the site's localhost-only switches.
const marketParams = new URLSearchParams(location.search);
const marketSnapshot = marketParams.get("offline") === "1";
const marketDefault = !marketParams.get("mint") && marketParams.get("bot") !== "1" &&
                      marketParams.get("site") !== "0";
if (marketDefault || marketSnapshot) marketParams.set("site", "1");
if (marketSnapshot) {
  marketParams.delete("mint");
  marketParams.delete("bot");
  document.querySelector("#test").textContent = "离线快照";
  const retry = document.createElement("a");
  const liveUrl = new URL(location.href);
  liveUrl.searchParams.delete("offline");
  retry.href = liveUrl.href;
  retry.textContent = "返回实时";
  document.querySelector("#test").after(retry);
}
function marketLabel(timestamp) {
  return "离线快照 " + new Date(timestamp).toLocaleString("zh-CN", {hour12:false});
}

let marketSwitching = false;
async function readMarket(path) {
  if (!path.startsWith("/api/")) return fetch(path);
  const kind = path.split("?")[0].slice(5);
  if (marketSnapshot) return fetch("/snapshot/" + kind + ".json");
  if (!marketDefault) return fetch(path);
  // Switch the whole page to one capture, never mix archived and live rows.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(path, {signal:AbortSignal.timeout(6000)});
      if (response.ok) return response;
    } catch {}
    if (!attempt) await new Promise(resolve => setTimeout(resolve, 600));
  }
  if (!marketSwitching) {
    marketSwitching = true;
    const backup = new URL(location.href);
    backup.searchParams.set("offline", "1");
    location.replace(backup.href);
  }
  throw new Error("Switching to the local snapshot");
}

// Keep the rest of the dashboard usable if WebGL2 is disabled.
function marketRoom(create, canvas) {
  try { return create(canvas); }
  catch (error) {
    console.warn("3D view unavailable", error);
    canvas.style.background = "white url(/pfp.png) center/contain no-repeat";
    canvas.title = "当前浏览器无法运行 3D 场景，请启用 WebGL 2。";
    const noop = () => {};
    return {set:noop, chart:noop, talk:noop, ordered:noop, buy:noop, sell:noop, lookAway:noop};
  }
}
