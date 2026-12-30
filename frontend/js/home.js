const toggle = document.getElementById("toggle");
const closeNav = () => toggle.setAttribute("aria-expanded", "false");
toggle.onclick = () =>
  toggle.setAttribute(
    "aria-expanded",
    String(toggle.getAttribute("aria-expanded") !== "true"),
  );
document.addEventListener("click", (event) => {
  if (!toggle.contains(event.target)) closeNav();
});
document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    toggle.getAttribute("aria-expanded") === "true"
  ) {
    closeNav();
    toggle.focus();
  }
});
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
if (!reduced.matches) {
  const stages = [
    ["✓", "Ready to collect"],
    ["＋", "Order received"],
    ["◷", "In the kitchen"],
  ];
  let i = 0;
  setInterval(() => {
    if (document.hidden || reduced.matches) return;
    i = (i + 1) % stages.length;
    const ticket = document.querySelector(".ticket");
    ticket.querySelector("b").textContent = stages[i][0];
    ticket.querySelector("strong").textContent = stages[i][1];
    ticket.animate(
      [
        { transform: "translateY(6px) rotate(-2deg)", opacity: 0.7 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 400, easing: "ease-out" },
    );
  }, 3400);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) =>
      entries.forEach(({ target, isIntersecting }) => {
        if (!isIntersecting) return;
        observer.unobserve(target);
        target.animate(
          [
            { transform: "translateY(18px)", opacity: 0 },
            { transform: "none", opacity: 1 },
          ],
          { duration: 450, easing: "ease-out" },
        );
      }),
    );
    document
      .querySelectorAll(".venues a,li,.slip")
      .forEach((el) => observer.observe(el));
  }
}
new QRCode(document.querySelector("#qr"), {
  text: document.querySelector("#demo").href,
  width: 180,
  height: 180,
  colorDark: "#321d17",
  correctLevel: QRCode.CorrectLevel.M,
});
