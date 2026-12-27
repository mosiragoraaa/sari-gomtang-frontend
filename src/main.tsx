import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ServerApp from "./ServerApp";
import "@fontsource/ibm-plex-sans-kr/400.css";
import "@fontsource/ibm-plex-sans-kr/700.css";
import "./styles.css";
import "./polish.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Preview-only branch: always exercise the real backend flow.
        The published demo branch remains unchanged. */}
    <ServerApp />
  </StrictMode>,
);
