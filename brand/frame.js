// Adds the logo tag, handle and page counter to every .slide. Loaded by each post's slides.html / reel.html,
// so the page looks the same in a browser as in the render. Handle and name come from here only.
(function () {
  const HANDLE = "@animechai_";
  const slides = document.querySelectorAll(".slide");
  slides.forEach((s, i) => {
    if (!s.querySelector(".logo-tag")) {
      const t = document.createElement("div");
      t.className = "logo-tag";
      t.innerHTML = '<div class="cup">AC</div><div class="word">ANIME</div><div class="word">CHAI</div>';
      s.appendChild(t);
    }
    if (s.classList.contains("reel")) return;
    const h = document.createElement("div");
    h.className = "handle"; h.textContent = HANDLE; s.appendChild(h);
    if (slides.length > 1) {
      const p = document.createElement("div");
      p.className = "pager"; p.textContent = i === 0 ? "SWIPE →" : `${i + 1}/${slides.length}`; s.appendChild(p);
    }
  });
})();
