import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Fira Sans, bundled locally (no font CDN) in the three weights the UI uses.
import "@fontsource/fira-sans/400.css";
import "@fontsource/fira-sans/500.css";
import "@fontsource/fira-sans/600.css";
// Pixel font for the Retro theme. Browsers only download it when it's used.
import "@fontsource/jersey-10/400.css";
import "./styles/index.css";
import { App } from "./app/App";
import { bootstrap } from "./app/bootstrap";
import { StartupError } from "./app/StartupError";
import { initPlatform } from "./services/platform";

async function boot() {
  const rootEl = document.getElementById("root");
  if (!rootEl) throw new Error("#root element missing from index.html");
  const root = createRoot(rootEl);
  try {
    // The platform adapter and stored state are ready before the first render,
    // so components can read them synchronously.
    await initPlatform();
    await bootstrap();
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (err) {
    console.error(err);
    root.render(<StartupError error={err} />);
  }
}

void boot();
