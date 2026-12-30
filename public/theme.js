// Runs before the page draws, so dark mode never flashes white.
(function () {
  var choice = "system";
  try { choice = localStorage.getItem("paydayTheme") || "system"; } catch (e) {}
  var dark = choice === "dark" || (choice !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
