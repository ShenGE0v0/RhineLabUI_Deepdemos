import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/components/ui";
import "@/styles/global.css";
import "@/preview/preview.css";
import { PreviewApp } from "@/preview/PreviewApp";

(window as unknown as { __RHINE_BOOTED__?: boolean }).__RHINE_BOOTED__ = true;
document.getElementById("loading")?.replaceChildren();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PreviewApp />
  </StrictMode>,
);
