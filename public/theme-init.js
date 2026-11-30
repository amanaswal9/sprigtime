// Apply the saved theme before anything is drawn, so a dark theme never
// flashes white on launch. src/services/theme.ts keeps these values up to date.
// This lives in its own file, not inside index.html, so the content security
// policy can forbid inline scripts.
try {
  var theme = localStorage.getItem("sprigtime.theme");
  var style = localStorage.getItem("sprigtime.style");
  if (theme === "retro") {
    theme = "light";
    style = "retro";
  }
  var amoled = theme === "amoled";
  var dark = amoled || theme === "dark" || (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  var root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.classList.toggle("amoled", amoled);
  root.classList.toggle("retro", style === "retro");
} catch (e) {
  // Storage can be unavailable (private browsing); the default theme applies.
}
