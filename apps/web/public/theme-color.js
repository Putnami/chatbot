// Keeps <meta name="theme-color"> in step with the dark class next-themes sets.
(function () {
  var html = document.documentElement;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  function updateThemeColor() {
    var isDark = html.classList.contains("dark");
    meta.setAttribute("content", isDark ? "hsl(240deg 10% 3.92%)" : "hsl(0 0% 100%)");
  }
  var observer = new MutationObserver(updateThemeColor);
  observer.observe(html, { attributes: true, attributeFilter: ["class"] });
  updateThemeColor();
})();
