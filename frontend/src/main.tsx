import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { AccountProvider } from "./account/AccountProvider";
import { applyDensity, applyTheme, densityKey, readPreference, themeKey } from "./account/displayPreferences";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Không tìm thấy phần tử gốc của ứng dụng.");
}

applyDensity(readPreference(densityKey));
applyTheme(readPreference(themeKey));

hydrateRoot(
  root,
  <StrictMode>
    <AccountProvider><App page={JSON.parse(document.getElementById("catalog-page")!.textContent!)} /></AccountProvider>
  </StrictMode>,
);
