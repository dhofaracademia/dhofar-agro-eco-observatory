import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./i18n";
import "./index.css";
import App from "./App";

const basename = (import.meta.env.BASE_URL || "/").replace(/\/$/, "") || "/";

const app = (
  <StrictMode>
    <BrowserRouter basename={basename === "/" ? undefined : basename}>
      <App />
    </BrowserRouter>
  </StrictMode>
);

const root = document.getElementById("root")!;
// URL-dependent language links may include query strings or fragments.
if (root.hasChildNodes() && !location.search && !location.hash && !location.pathname.endsWith("/")) {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
