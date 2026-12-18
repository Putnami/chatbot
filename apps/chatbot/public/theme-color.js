(() => {
  const html = document.documentElement;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  function updateThemeColor() {
    const isDark = html.classList.contains("dark");
    meta.setAttribute(
      "content",
      isDark ? "hsl(240deg 10% 3.92%)" : "hsl(0 0% 100%)"
    );
  }
  new MutationObserver(updateThemeColor).observe(html, {
    attributeFilter: ["class"],
    attributes: true,
  });
  updateThemeColor();
})();
