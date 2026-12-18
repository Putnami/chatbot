// Keeps <meta name="theme-color"> in step with the dark class next-themes sets.
(() => {
  const LIGHT_THEME_COLOR = "hsl(0 0% 100%)";
  const DARK_THEME_COLOR = "hsl(240deg 10% 3.92%)";
  const html = document.documentElement;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  const updateThemeColor = () => {
    const isDark = html.classList.contains("dark");
    meta.setAttribute("content", isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  };
  new MutationObserver(updateThemeColor).observe(html, {
    attributeFilter: ["class"],
    attributes: true,
  });
  updateThemeColor();
})();
