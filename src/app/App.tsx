import { createHashRouter, RouterProvider } from "react-router";
import { routes } from "./routes";

// Hash routing: the app is served from file-like origins inside Capacitor and
// Tauri, where history-API paths would 404 on reload.
const router = createHashRouter(routes);

export function App() {
  return <RouterProvider router={router} />;
}
