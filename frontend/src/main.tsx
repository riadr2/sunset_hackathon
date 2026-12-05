import { Capacitor } from "@capacitor/core";
import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { Toaster } from "sonner";

import { router } from "./app/routes";
import "./index.css";

if (Capacitor.isNativePlatform()) {
  const defaultOrigin = "http://172.20.10.3:8000";
  const getOrigin = () => (localStorage.getItem("ubma_api_origin") || defaultOrigin).replace(/\/+$/, "");
  const rewrite = (u: string) =>
    u.startsWith("/api/") || u.startsWith("/uploads/") ? `${getOrigin()}${u}` : u;

  const origFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === "string") return origFetch(rewrite(input), init);
    return origFetch(input, init);
  };

  const OrigES = window.EventSource;
  window.EventSource = class extends OrigES {
    constructor(url: string | URL, eventSourceInitDict?: EventSourceInit) {
      super(typeof url === "string" ? rewrite(url) : url, eventSourceInitDict);
    }
  } as typeof EventSource;

  const origOpen = window.open.bind(window);
  window.open = (url?: string | URL, target?: string, features?: string) => {
    const next = typeof url === "string" ? rewrite(url) : url;
    return origOpen(next, target, features);
  };

  // Clear any stale ServiceWorker caches inside native WebView so updates never white-screen
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
  }
  if ("caches" in window) {
    caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
    <Toaster position="bottom-right" richColors />
  </React.StrictMode>
);
