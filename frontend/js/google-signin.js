// Google Identity Services supplies the branded button and handles account choice.
(async function setupGoogle() {
  const field = (id) => document.getElementById(id);
  const kitchen = !!field("login-user");
  const role = kitchen ? "kitchen" : "owner";
  const panel = field("google-panel");
  const status = field("google-message");
  const link = field("google-link");
  const button = field("google-button");
  const register = () =>
    !kitchen && field("registerForm").style.display !== "none";
  const slug = () =>
    field(kitchen ? "login-id" : register() ? "regSlug" : "loginSlug")
      .value.trim()
      .toLowerCase();
  const username = () =>
    kitchen ? field("login-user").value.trim().toLowerCase() : undefined;
  let pending = null;
  let busy = false;
  function reset() {
    pending = null;
    link.hidden = true;
    status.textContent = "";
  }
  panel.querySelector("#google-cancel").onclick = reset;
  if (!kitchen) {
    field("registerTabBtn").addEventListener("click", reset);
    field("loginTabBtn").addEventListener("click", reset);
  }
  field(kitchen ? "login-id" : "loginSlug").addEventListener("input", reset);
  async function exchange(credential, bind = false) {
    if (busy) return;
    const id = slug();
    const creating = register();
    if (!/^[a-z0-9_-]{1,64}$/.test(id)) {
      status.textContent =
        "Enter your restaurant ID, then continue with Google.";
      return;
    }
    if (creating && !field("regName").value.trim()) {
      status.textContent = "Enter a restaurant name before continuing.";
      return;
    }
    const body = { id, role, credential };
    if (creating) {
      body.venue = field("regVenue").value;
      body.name = field("regName").value.trim();
      body.description = field("regDesc").value.trim();
      body.themeColor = field("regColor").value;
      body.password = field("regPassword").value;
    } else {
      body.username = username();
      if (bind) {
        body.link = true;
        body.password = field(kitchen ? "login-pass" : "loginPassword").value;
        if (!body.password || (kitchen && !body.username)) {
          status.textContent =
            "Fill in your existing " +
            (kitchen ? "staff ID and " : "") +
            "password, then select Link and sign in.";
          return;
        }
      }
    }
    busy = true;
    status.textContent = "Verifying with Google…";
    try {
      const response = await fetch(
        creating ? "/api/restaurants" : "/api/google/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Google sign-in failed.");
      if (data.needsLink) {
        pending = { credential, id };
        status.textContent =
          "Link " +
          data.email +
          " to this " +
          role +
          " account? Enter your existing " +
          (kitchen ? "staff ID and " : "") +
          "password above to confirm once.";
        link.hidden = false;
        return;
      }
      reset();
      if (kitchen)
        location.replace(
          "admin.html?restaurant=" + encodeURIComponent(data.id),
        );
      else {
        localStorage.setItem("scan2serve_owner_slug", data.id);
        location.replace("owner.html");
      }
    } catch (e) {
      status.textContent = e.message;
    } finally {
      busy = false;
    }
  }
  field("google-bind").onclick = () => {
    if (pending && pending.id === slug()) exchange(pending.credential, true);
  };
  try {
    const response = await fetch("/api/google/config?role=" + role);
    const config = await response.json();
    if (!config.enabled) return;
    panel.hidden = false;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
    google.accounts.id.initialize({
      client_id: config.clientId,
      nonce: config.nonce,
      auto_select: false,
      callback: ({ credential }) => {
        reset();
        exchange(credential);
      },
    });
    google.accounts.id.renderButton(button, {
      type: "standard",
      theme: "outline",
      size: "large",
      shape: "rectangular",
      text: "continue_with",
      width: Math.min(380, Math.max(220, window.innerWidth - 70)),
    });
    if (!kitchen) field("regPassword").placeholder = "Optional with Google";
    status.textContent = "Enter your restaurant ID above before continuing.";
  } catch {
    panel.hidden = false;
    status.textContent =
      "Google sign-in could not load. Refresh or use your password.";
  }
})();
