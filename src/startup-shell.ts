/**
 * Thin boot entry. index.html paints the entry state and links startup.css, so
 * this module only starts the application and keeps its initialisation failure
 * recoverable even when the app chunk itself cannot load.
 */
import { showStartupError } from "./startup";

if (new URLSearchParams(location.search).has("scene")) {
  const controls = document.querySelector<HTMLElement>("#loading .entry-controls");
  if (controls) controls.style.visibility = "hidden";
}

void import("./app-entry").catch((error) => {
  console.error(error);
  const loading = document.getElementById("loading");
  if (loading) showStartupError(loading, error);
});
