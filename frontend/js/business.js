(() => {
  const el = (id) => document.getElementById(id);
  const owner = !!el("tab-sales");
  const esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const rupees = (v) =>
    v.toLocaleString("en-IN", { style: "currency", currency: "INR" });
  const day = (v) =>
    new Date(v).toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
  async function api(path, data) {
    const url = owner
      ? "/api/" +
        path +
        (path === "recovery/reset"
          ? ""
          : "?restaurant=" + encodeURIComponent(activeRestaurant.id))
      : staffUrl(path);
    const response = await fetch(
      url,
      data
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          }
        : {},
    );
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Try again");
    return result;
  }
  async function busy(button, output, fn) {
    button.disabled = true;
    output.textContent = "Working…";
    try {
      await fn();
    } catch (e) {
      output.textContent = e.message;
    } finally {
      button.disabled = false;
    }
  }
  const panel = document.querySelector(".seat-panel");
  panel.innerHTML =
    '<h3>Table access</h3><p>Give each party a fresh code when seated. Issuing another code replaces the previous one. Demo tables need no code.</p><div class="oprow"><label>Table<input min="1" max="50" type="number" value="1"></label><button>Issue code</button><button data-close>Close table</button></div><output></output>';
  const output = panel.querySelector("output"),
    input = panel.querySelector("input");
  input.oninput = () => (output.textContent = "");
  panel.querySelectorAll("button").forEach(
    (btn) =>
      (btn.onclick = () =>
        busy(btn, output, async () => {
          const table = input.value;
          const value = await api("tables", {
            table,
            close: btn.hasAttribute("data-close"),
          });
          output.textContent =
            "Table " +
            table +
            (value.closed
              ? " closed"
              : " · " +
                value.code +
                " · expires " +
                new Date(value.expires).toLocaleTimeString());
        })),
  );
  const counter = document.createElement("section");
  counter.className = "ops counter";
  counter.innerHTML =
    '<h3>Pickup counter</h3><p>Open a three-hour session. Display this QR at the counter to let guests order without typing a code. Starting again replaces the current code.</p><div class="oprow"><button id="open-counter">Open counter</button><button id="stop-counter">Close counter</button></div><output role="status"></output><div id="counter-qr"></div><a id="counter-link" hidden target="_blank" rel="noopener">Test pickup menu ↗</a>';
  panel.after(counter);
  const qr = el("counter-qr"),
    link = el("counter-link"),
    info = counter.querySelector("output");
  const buttons = counter.querySelectorAll("button");
  const expand = document.createElement("button");
  expand.textContent = "Display QR";
  expand.hidden = true;
  counter.append(expand);
  const screen = document.createElement("dialog");
  screen.className = "display-qr";
  screen.innerHTML =
    '<strong>Scan to order</strong><div></div><p></p><button type="button">Back to counter</button>';
  document.body.append(screen);
  screen.querySelector("button").onclick = () => screen.close();
  let expiry;
  function clearCode() {
    clearTimeout(expiry);
    if (screen.open) screen.close();
    qr.replaceChildren();
    link.hidden = true;
    link.removeAttribute("href");
    expand.hidden = true;
  }
  expand.onclick = () => {
    const box = screen.querySelector("div");
    box.replaceChildren();
    new QRCode(box, {
      text: link.href,
      width: 480,
      height: 480,
      correctLevel: QRCode.CorrectLevel.M,
    });
    screen.querySelector("p").textContent = info.textContent;
    screen.showModal();
  };
  for (const btn of buttons)
    btn.onclick = async () => {
      const close = btn.id === "stop-counter";
      if (
        (close || link.href) &&
        !confirm(
          close
            ? "Close pickup for new orders?"
            : "Replace the current pickup QR?",
        )
      )
        return;
      buttons.forEach((b) => (b.disabled = true));
      info.textContent = "Updating counter…";
      try {
        const result = await api("tables", { table: "pickup", close });
        clearCode();
        if (close) {
          info.textContent = "Closed for new orders";
          return;
        }
        const url = new URL("/menu.html", location.origin);
        url.searchParams.set(
          "restaurant",
          owner ? activeRestaurant.id : tenant,
        );
        url.hash = result.code;
        link.href = url.href;
        link.hidden = false;
        expand.hidden = false;
        expiry = setTimeout(
          () => {
            clearCode();
            info.textContent =
              "Session expired. Open the counter to start again.";
          },
          Math.max(0, result.expires - Date.now()),
        );
        info.textContent =
          "Pickup code " +
          result.code +
          " · expires " +
          new Date(result.expires).toLocaleTimeString();
        new QRCode(qr, {
          text: url.href,
          width: 228,
          height: 228,
          correctLevel: QRCode.CorrectLevel.M,
        });
      } catch (error) {
        info.textContent = error.message;
      } finally {
        buttons.forEach((b) => (b.disabled = false));
      }
    };
  window.setupService = (profile) => {
    const pickup = ["canteen", "cafe"].includes(profile.venue);
    if (!pickup || !profile.counterOpen) {
      clearCode();
      info.textContent = "";
    }
    document.body.classList.toggle("counter-mode", pickup);
    if (owner) {
      const select = el("owner-view").querySelector("[value=tables]");
      select.textContent = pickup ? "Pickup counter" : "Table codes";
      el("menuBtn").href =
        "/menu.html?restaurant=" + profile.id + (pickup ? "" : "&table=1");
    } else {
      const nav = document.querySelector("[data-tab=tables]");
      nav.lastChild.textContent = pickup ? " Pickup counter" : " Tables";
      if (pickup) {
        el("order-search-input").placeholder = "Pickup number or name";
        for (const [key, c] of Object.entries(profile.menu)) {
          const btn = el("menu-filter-" + key);
          if (btn) btn.textContent = c.label;
        }
      }
    }
  };
  if (!owner) return;
  el("make-code").onclick = (e) => {
    const out = el("recovery-output");
    busy(e.target, out, async () => {
      out.textContent = (await api("recovery/code", {})).code;
    });
  };
  el("reset-owner").onsubmit = (e) => {
    e.preventDefault();
    const form = e.target,
      out = form.querySelector("output");
    busy(form.querySelector("button"), out, async () => {
      await api("recovery/reset", Object.fromEntries(new FormData(form)));
      form.reset();
      out.textContent = "Password updated. Sign in with your new password.";
    });
  };
  const billing = el("tab-billing");
  async function plans(data) {
    billing.textContent = "Checking plan…";
    try {
      const { plans, sub, active, enabled, limit, test } = await api(
        "billing",
        data,
      );
      const open = sub && !sub.ended && !sub.creating;
      billing.innerHTML = `<h2>Restaurant plan</h2><p>${enabled ? (test ? "Test mode · " : "") + esc(active) + " · " + limit + " tables" : "Billing is offline. No subscription charges. Up to 50 tables during preview."}</p>
 ${sub?.until > Date.now() ? "<p>Paid through " + day(sub.until) + (sub.ending || sub.ended ? " · Renewal off" : "") + "</p>" : ""}
 ${open && sub.url ? '<a href="' + esc(sub.url) + '" target="_blank" rel="noopener">Continue to Razorpay ↗</a>' : ""}
 <div class="metrics">${Object.entries(plans)
   .map(
     ([name, p]) =>
       `<article><h3>${name}</h3><strong>${rupees(p.price)}</strong> / month<p>Tables 1–${p.tables}</p>${enabled && !open && p.price && active === "starter" ? '<button data-plan="' + name + '">Subscribe</button>' : ""}</article>`,
   )
   .join("")}</div>
 <p>Paid plans renew monthly for up to 60 cycles. Cancel to return to Starter after your paid period. Refresh after checkout to see the confirmed charge.</p>
 <div class="oprow"><button id="refresh-plan">Refresh</button>${enabled && open && !sub.ending ? '<button id="cancel-plan">Cancel subscription</button>' : ""}</div>`;
      el("refresh-plan").onclick = () => window.openBusiness("billing");
      billing
        .querySelectorAll("[data-plan]")
        .forEach(
          (b) =>
            (b.onclick = () =>
              window.openBusiness("billing", { plan: b.dataset.plan })),
        );
      if (el("cancel-plan"))
        el("cancel-plan").onclick = () => {
          if (confirm("Cancel your subscription?"))
            window.openBusiness("billing", { cancel: true });
        };
    } catch (e) {
      billing.textContent = e.message;
    }
  }
  const start = el("start-day"),
    end = el("end-day"),
    download = el("download-sales"),
    ledger = el("ledger");
  start.value = day(Date.now() - 6 * 86400000);
  end.value = day(Date.now());
  const csv = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^(?=\s*[=+@-])/, "'")
      .replaceAll('"', '""') +
    '"';
  async function sales() {
    download.disabled = true;
    ledger.textContent = "Loading orders…";
    try {
      if (!start.value || !end.value || start.value > end.value)
        throw Error("Choose a valid date range");
      const orders = (await api("orders")).filter(
        (o) => day(o.timestamp) >= start.value && day(o.timestamp) <= end.value,
      );
      const paid = (o) => o.paidAt || o.paymentId;
      const money = orders.filter(
        (o) => paid(o) && o.paymentMethod !== "Test payment",
      );
      const sum = (rows) =>
        rows.reduce((total, o) => total + Math.round(o.total * 100), 0) / 100;
      const gross = sum(money),
        refund = sum(money.filter((o) => o.refund === "processed"));
      const count = orders.filter((o) => o.status === "cancelled").length;
      ledger.innerHTML =
        `<div class="metrics">${[
          ["Collected", gross],
          ["Refunded", refund],
          ["Net receipts", gross - refund],
        ]
          .map(
            ([name, value]) =>
              "<article>" +
              name +
              "<strong>" +
              rupees(value) +
              "</strong></article>",
          )
          .join("")}</div><p>${orders.length} orders · ${count} cancelled</p>` +
        orders
          .map(
            (
              o,
              i,
            ) => `<article><div class="oprow"><b>${o.pickup ? "Pickup #" + esc(o.invoice) : "Table " + esc(o.table)} · ${rupees(o.total)}</b><a target="_blank" rel="noopener" href="order-status.html?restaurant=${encodeURIComponent(activeRestaurant.id)}&order=${encodeURIComponent(o.id)}">Invoice #${esc(o.invoice || o.id.slice(-6))} ↗</a></div><p>${day(o.timestamp)} · ${esc(o.status)} · ${esc(o.paymentMethod)} ${o.refund ? " · Refund " + esc(o.refund) : ""}</p>
 <details><summary>Items and actions</summary><p>${o.items.map((x) => x.qty + " × " + esc(x.name)).join(", ")}</p>
 <div class="oprow" data-index="${i}">${!paid(o) && o.status !== "cancelled" ? '<button data-action="cash">Record cash received</button>' : ""}
 ${!["served", "cancelled"].includes(o.status) ? '<button data-action="cancel">Cancel order</button>' : paid(o) && !o.refund ? '<button data-action="refund">' + (o.paymentId ? "Issue online refund" : "Record cash returned") + "</button>" : ""}</div><output></output></details></article>`,
          )
          .join("");
      ledger.querySelectorAll("[data-action]").forEach(
        (btn) =>
          (btn.onclick = () => {
            const o = orders[btn.parentElement.dataset.index],
              action = btn.dataset.action;
            if (
              !confirm(
                btn.textContent +
                  " · " +
                  rupees(o.total) +
                  (o.pickup
                    ? " · Pickup #" + o.invoice
                    : " · Table " + o.table) +
                  "?" +
                  (action === "cancel" && paid(o)
                    ? " Refund separately after cancellation."
                    : ""),
              )
            )
              return;
            busy(btn, btn.parentElement.nextElementSibling, async () => {
              await api("sales/action", { action, id: o.id });
              await sales();
            });
          }),
      );
      download.disabled = false;
      download.onclick = () => {
        const rows = [
          [
            "Date IST",
            "Order",
            "Invoice",
            "Service",
            "Status",
            "Method",
            "Subtotal INR",
            "Tax INR",
            "Total INR",
            "Paid UTC",
            "Refund",
            "Returned UTC",
          ],
          ...orders.map((o) => [
            day(o.timestamp),
            o.id,
            o.invoice,
            o.pickup ? "Pickup #" + o.invoice : o.table,
            o.status,
            o.paymentMethod,
            o.subtotal,
            o.tax,
            o.total,
            o.paidAt,
            o.refund,
            o.refundedAt,
          ]),
        ];
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([rows.map((r) => r.map(csv).join(",")).join("\r\n")], {
            type: "text/csv;charset=utf-8",
          }),
        );
        a.download = "sales-" + start.value + "-" + end.value + ".csv";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      };
    } catch (e) {
      ledger.textContent = e.message;
    }
  }
  start.onchange = end.onchange = el("reload-sales").onclick = sales;
  window.openBusiness = (tab, data) =>
    tab === "billing" ? plans(data) : sales();
})();
