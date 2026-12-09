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
