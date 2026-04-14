import { NextResponse } from "next/server";

export async function GET() {
  const script = `(() => {
  const script = document.currentScript;
  if (!script) return;

  const organizationId = script.getAttribute("data-organization-id") || "";
  const widgetUrl = script.getAttribute("data-widget-url") || "http://localhost:3001";
  const title = script.getAttribute("data-title") || "Support";

  if (!organizationId) {
    console.error("Widget embed: missing data-organization-id attribute.");
    return;
  }

  const frameSrc = widgetUrl + (widgetUrl.includes("?") ? "&" : "?") + "organizationId=" + encodeURIComponent(organizationId);

  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.right = "20px";
  container.style.bottom = "20px";
  container.style.zIndex = "2147483000";
  container.style.fontFamily = "Arial, sans-serif";

  const button = document.createElement("button");
  button.textContent = title;
  button.style.height = "48px";
  button.style.padding = "0 18px";
  button.style.borderRadius = "999px";
  button.style.border = "none";
  button.style.background = "#0b63f3";
  button.style.color = "#fff";
  button.style.fontWeight = "600";
  button.style.boxShadow = "0 8px 20px rgba(11,99,243,0.25)";
  button.style.cursor = "pointer";

  const frame = document.createElement("iframe");
  frame.src = frameSrc;
  frame.title = "Support Widget";
  frame.style.width = "380px";
  frame.style.maxWidth = "calc(100vw - 24px)";
  frame.style.height = "680px";
  frame.style.maxHeight = "calc(100vh - 90px)";
  frame.style.border = "1px solid #d4d4d8";
  frame.style.borderRadius = "16px";
  frame.style.boxShadow = "0 18px 45px rgba(2,8,23,0.22)";
  frame.style.background = "#fff";
  frame.style.display = "none";
  frame.allow = "microphone; clipboard-read; clipboard-write";

  let open = false;
  button.addEventListener("click", () => {
    open = !open;
    frame.style.display = open ? "block" : "none";
    button.textContent = open ? "Close" : title;
  });

  container.appendChild(frame);
  container.appendChild(button);
  document.body.appendChild(container);
})();`;

  return new NextResponse(script, {
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "public, max-age=60",
    },
  });
}
