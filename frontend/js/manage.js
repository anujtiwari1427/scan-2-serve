const field = (id) => document.getElementById(id);
const staffForm = field("staff-form"),
  paymentForm = field("payment-form");
let staffIds = [];
function renderSettings(data) {
  field("manage-result").textContent = data.demo
    ? "Create your own restaurant to manage staff and connect Razorpay."
    : "Restaurant ID · " + activeRestaurant.id;
  field("staff-panel").hidden = field("pay-panel").hidden = data.demo;
  if (data.demo) return;
  field("webhook-url").value =
    location.origin + "/api/webhook/" + activeRestaurant.id;
  field("staff-url").href = "admin.html?restaurant=" + activeRestaurant.id;
  staffIds = data.staff;
  field("staff-list").replaceChildren(
    ...staffIds.map((username) => {
      const row = document.createElement("div"),
        remove = document.createElement("button");
      remove.textContent = "Revoke access";
      remove.onclick = () => {
        if (confirm("Sign out " + username + " and revoke access?"))
          loadSettings("staff", { username, remove: true });
      };
      row.append(username, remove);
      return row;
    }),
  );
  const pay = data.payment;
  field("payment-state").textContent = !pay
    ? "Pay at counter only. Connect your Razorpay account for online checkout."
    : (pay.enabled ? "Enabled" : "Disabled") +
      " · Razorpay " +
      pay.mode +
      " mode" +
      (pay.mode === "test" ? " · No real money collected." : "");
  const toggle = field("payment-toggle");
  toggle.hidden = !pay;
  toggle.textContent = pay?.enabled
    ? "Disable online payments"
    : "Enable online payments";
  toggle.onclick = () =>
    loadSettings("payments/config", { enabled: !pay.enabled });
}
async function loadSettings(route, body) {
  const buttons = document.querySelectorAll("#tab-manage button");
  buttons.forEach((b) => (b.disabled = true));
  try {
    const result = await fetch(
      "/api/" +
        route +
        "?restaurant=" +
        encodeURIComponent(activeRestaurant.id),
      body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {},
    );
    const data = await result.json();
    if (!result.ok) throw Error(data.error || "Unable to load settings");
    renderSettings(data);
    if (body) {
      staffForm.reset();
      paymentForm.reset();
      staffForm.querySelector("button").textContent = "Create staff account";
      showToast("Settings saved", "success");
    }
  } catch (e) {
    field("manage-result").textContent = e.message;
    showToast(e.message, "error");
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}
staffForm.oninput = () =>
  (staffForm.querySelector("button").textContent = staffIds.includes(
    staffForm.elements.username.value,
  )
    ? "Reset password"
    : "Create staff account");
staffForm.onsubmit = (e) => {
  e.preventDefault();
  const values = Object.fromEntries(new FormData(staffForm));
  if (
    !staffIds.includes(values.username) ||
    confirm("Change password and end all sessions for " + values.username + "?")
  )
    loadSettings("staff", values);
};
paymentForm.onsubmit = (e) => {
  e.preventDefault();
  loadSettings(
    "payments/config",
    Object.fromEntries(new FormData(paymentForm)),
  );
};
