// Format currency (Indian Rupees ₹)
function formatPrice(val) {
  return (
    "₹" +
    Number(val || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  );
}

// Global Toast notifications
function showToast(msg, type = "info", duration = 3200) {
  let container = document.querySelector(".toast-container");
  if (!container) {
    container = document.createElement("div");
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  const icons = {
    success: "✓",
    error: "✕",
    info: "ℹ",
    warning: "⚠",
  };
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = (icons[type] || "•") + " " + msg;
  container.replaceChildren(toast);
  container.setAttribute("role", "status");
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(10px)";
    toast.style.transition = "all 0.25s ease";
    setTimeout(() => toast.remove(), 250);
  }, duration);
}

function escapeText(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
