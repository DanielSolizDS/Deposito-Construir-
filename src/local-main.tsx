import React from "react";
import { createRoot } from "react-dom/client";
import { AuthProvider } from "./context/AuthContext.tsx";
import { LocalCommercePage } from "./pages/local/LocalCommercePage.tsx";
import { configureApiBase, getApiBase } from "./utils/api.ts";
import "./index.css";

try {
  configureApiBase(localStorage.getItem("construir-server-url") || null);
} catch {
  configureApiBase(null);
}
function navigate(path: string) {
  const server = getApiBase();
  if (server) {
    window.location.href = server + path;
    return;
  }
  if (path === "/") {
    window.location.href = new URL("../preview/", location.href).href;
    return;
  }
  window.alert(
    "Configure o endereço do servidor em Configurações para abrir a loja conectada.",
  );
}
createRoot(document.getElementById("root")!).render(
  <AuthProvider>
    <LocalCommercePage standalone onNavigate={navigate} />
  </AuthProvider>,
);
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(new URL("sw.js", document.baseURI), { scope: "./" })
      .catch(() => {});
  });
}
// Celulares sem botão de voltar (e telas cheias) precisam de um caminho visível para o site.
const back = document.createElement("a");
back.href = new URL("../preview/", location.href).href;
back.textContent = "← Voltar ao site";
back.className = "local-back";
back.style.cssText =
  "position:fixed;left:14px;bottom:14px;z-index:60;display:inline-flex;align-items:center;min-height:48px;padding:0 20px;border-radius:30px;background:#23282d;color:#fff;font-weight:700;font-size:14px;text-decoration:none;box-shadow:0 5px 18px #0004;border:1px solid #ffffff30";
document.body.style.paddingBottom = "84px";
document.body.appendChild(back);
