const $ = (selector) => document.querySelector(selector);
const params = new URLSearchParams(location.search);
const restaurant = params.get("restaurant") ?? "royalspice";
let table = params.get("table") || "";
if (!/^([1-9]|[1-4]\d|50)$/.test(table)) table = "";
const url = (page, order) =>
  page +
  ".html?" +
  new URLSearchParams({
    restaurant,
    ...(table ? { table } : {}),
    ...(order ? { order } : {}),
  });
const page = document.body.dataset.page;
const content = $("#content"),
  dialog = $("dialog");
const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const money = (n) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
let profile,
  menu,
  dishes,
  category = "",
  cart = [],
  pending = false,
  timer;
const pickup = () => table === "pickup";
const locationName = (order) =>
  order.pickup
    ? "Pickup #" + String(order.invoice).padStart(3, "0")
    : "Table " + order.table;
const cartKey = () => JSON.stringify([restaurant, table]);
const store = (k, v) => {
  try {
    sessionStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const read = (k) => {
  try {
    return JSON.parse(sessionStorage.getItem(k));
  } catch {
    return null;
  }
};
const dish = (id) => dishes.find((i) => i.id === id);
const image = (i) =>
  i.image
    ? '<img decoding="async" loading="lazy" alt="" src="' +
      esc(i.image) +
      "\" onerror=\"this.replaceWith(Object.assign(document.createElement('span'),{className:'placeholder',textContent:''}))\">"
    : '<span class="placeholder"></span>';
async function api(path, body) {
  const res = await fetch("/api/" + path, {
    signal: AbortSignal.timeout(12000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
function notice(text) {
  clearTimeout(timer);
  $("#notice").textContent = text;
  timer = setTimeout(() => ($("#notice").textContent = ""), 3800);
}
function sheet(html) {
  $("#error").textContent = "";
  $("#sheet").innerHTML = html;
  if (!dialog.open) dialog.showModal();
}
$("#close").onclick = () => dialog.close();
dialog.oncancel = (e) => {
  if (pending) e.preventDefault();
};
function selectTable(callback) {
  sheet(
    '<h2>Select your table</h2><p>Check the number on your table.</p><div class="numbers">' +
      Array.from(
        { length: 50 },
        (_, i) =>
          '<button aria-pressed="' +
          (table === String(i + 1)) +
          '">' +
          (i + 1) +
          "</button>",
      ).join("") +
      "</div>",
  );
  $(".numbers").onclick = (e) => {
    if (e.target.tagName !== "BUTTON") return;
    table = e.target.textContent;
    history.replaceState(null, "", url("menu"));
    store(cartKey(), cart);
    dialog.close();
    tools();
    callback?.();
  };
}
function tools() {
  const last = read("last" + cartKey());
  $("#tools").innerHTML =
    (page === "menu"
      ? '<button id="table">' +
        (table ? "Table " + table : "Select table") +
        " ▾</button>"
      : "") + '<button id="service">Get help</button>';
  if (pickup())
    $("#tools").innerHTML = '<span class="pick-label">Counter pickup</span>';
  if ($("#table")) $("#table").onclick = () => selectTable();
  if ($("#service"))
    $("#service").onclick = () => (table ? service() : selectTable(service));
  if ($("#last"))
    $("#last").innerHTML = last
      ? '<a href="' + url("order-status", last) + '">Track last order →</a>'
      : "";
}
function codeField() {
  return profile.requiresCode
    ? "<label>" +
        (pickup() ? "Counter code" : "Table code from staff") +
        '<input id="seat-code" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="8 digits" value="' +
        esc(read("seat" + cartKey())) +
        '"></label>'
    : "";
}
function seatCode() {
  const code = $("#seat-code")?.value.trim();
  if (code) store("seat" + cartKey(), code);
  return code;
}
function service() {
  sheet(
    "<small>Table " +
      table +
      "</small><h2>How can we help?</h2>" +
      codeField() +
      '<div class="requests">' +
      Object.entries({
        waiter: "Call waiter",
        water: "Water",
        cutlery: "Napkins",
        bill: "Ask for bill",
      })
        .map(
          ([type, label]) =>
            '<button data-type="' + type + '">' + label + "</button>",
        )
        .join("") +
      "</div>",
  );
  $(".requests").onclick = async (e) => {
    const type = e.target.dataset.type;
    if (!type || pending) return;
    lock(true);
    try {
      await api("service-call", { restaurant, table, type, code: seatCode() });
      dialog.close();
      notice("Request sent for table " + table);
    } catch (e) {
      $("#error").textContent = e.message;
    } finally {
      lock(false);
    }
  };
}
function lock(state) {
  pending = state;
  dialog
    .querySelectorAll("button,input,textarea,select")
    .forEach((el) => (el.disabled = state));
}
function overview() {
  content.innerHTML =
    '<section class="hero"><div><small>Welcome to</small><h1>' +
    esc(profile.name) +
    "</h1><p>" +
    esc(profile.description) +
    "</p><p>" +
    esc(profile.hours) +
    "</p><p>" +
    esc(profile.address) +
    '</p><div class="actions"><a class="btn" href="' +
    url("menu") +
    '">Browse the menu →</a>' +
    (profile.phone
      ? '<a href="tel:' + esc(profile.phone) + '">Call to reserve</a>'
      : "") +
    '</div></div><div class="photo"><img alt="Dining room" src="assets/hero.png"></div></section>';
}
function openMenu() {
  const closed = pickup() && profile.counterOpen === false;
  cart = (read(cartKey()) || []).filter(
    (i) => dish(i.id) && !dish(i.id).outOfStock,
  );
  content.innerHTML = `<div class="cover"><small>${pickup() ? (profile.venue === "cafe" ? "Café menu" : "Canteen menu") : "Table menu"}</small><h1>${esc(profile.name)}</h1><p>${esc(profile.description)}</p><div id="last"></div>${pickup() ? '<img src="assets/runner.svg" alt="">' : ""}</div>${!profile.requiresCode ? '<aside class="sample-note">Demo only · No food will be prepared. Use sample details.</aside>' : ""}
 <div class="filters"><div class="row"><input id="search" aria-label="Search dishes" placeholder="Search the menu" type="search">
 <select id="filter" aria-label="Filter dishes"><option value="">All dishes</option><option value="veg">Vegetarian</option><option value="nonveg">Non-veg</option><option value="popular">Popular</option><option value="chef">Chef’s picks</option><option value="spicy">Spicy</option></select></div>
 <div id="cats"><button data-key="" aria-pressed="true">All</button>${Object.entries(
   menu,
 )
   .map(
     ([key, c]) =>
       '<button data-key="' + esc(key) + '">' + esc(c.label) + "</button>",
   )
   .join("")}</div></div>
 ${closed ? '<p class="closed">Pickup is closed. You can browse the menu until staff open the counter.</p>' : ""}<section id="results"></section><button class="btn" id="basket" hidden></button>`;
  tools();
  $("#search").oninput = () => {
    render();
    if ($(".filters").getBoundingClientRect().top < 1)
      $(".filters").scrollIntoView();
  };
  $("#filter").onchange = $("#search").oninput;
  $("#cats").onclick = (e) => {
    if (!e.target.matches("button")) return;
    category = e.target.dataset.key;
    e.target.scrollIntoView({ block: "nearest", inline: "center" });
    $("#cats")
      .querySelectorAll("button")
      .forEach((b) => b.setAttribute("aria-pressed", b === e.target));
    render();
    $(".filters").scrollIntoView();
  };
  $("#basket").onclick = review;
  render();
}
const tags = {
  veg: "Vegetarian",
  nonveg: "Non-veg",
  popular: "Popular",
  spicy: "Spicy",
  chef: "Chef’s pick",
  vegan: "Vegan",
};
const labels = (i) =>
  (i.badges || [])
    .map((b) => tags[b])
    .filter(Boolean)
    .join(" · ");
function stepper(i) {
  if (pickup() && profile.counterOpen === false) return "<b>Closed</b>";
  const qty = cart.find((c) => c.id === i.id)?.qty || 0;
  if (i.outOfStock) return "<b>Sold out</b>";
  return `<div class="step" data-id="${esc(i.id)}">${qty ? `<button aria-label="Remove one" data-change="-1">−</button><b>${qty}</b>` : ""}<button aria-label="Add ${esc(i.name)}" data-change="1" ${qty >= 99 ? "disabled" : ""}>${qty ? "+" : "Add +"}</button></div>`;
}
function render() {
  const term = $("#search").value.trim().toLowerCase(),
    filter = $("#filter").value;
  let html = "";
  for (const [key, c] of Object.entries(menu)) {
    if (category && category !== key) continue;
    const matches = c.items.filter(
      (i) =>
        (!filter || i.badges?.includes(filter)) &&
        (i.name + " " + (i.desc || "")).toLowerCase().includes(term),
    );
    if (!matches.length) continue;
    html += `<h2>${esc(c.label)} <span>${matches.length}</span></h2><div class="grid">${matches
      .map(
        (i) => `<article class="dish" data-sold="${!!i.outOfStock}">
 <button class="detail" data-detail="${esc(i.id)}">${image(i)}<div><small>${labels(i)}</small><h3>${esc(i.name)}</h3><p>${esc(i.desc)}</p></div></button>
 <div class="row"><b>${money(i.price)}</b>${stepper(i)}</div></article>`,
      )
      .join("")}</div>`;
  }
  $("#results").innerHTML =
    html ||
    '<p>No matching dishes.</p><button id="reset">Clear filters</button>';
  if ($("#reset"))
    $("#reset").onclick = () => {
      $("#search").value = $("#filter").value = "";
      $("#cats button").click();
      $("#search").focus({ preventScroll: true });
    };
  basket();
}
function basket() {
  const count = cart.reduce((a, i) => a + i.qty, 0);
  $("#basket").hidden = !count || (pickup() && profile.counterOpen === false);
  $("#basket").innerHTML =
    `<span>${count} ${count === 1 ? "item" : "items"} · ${money(totals().total)}</span> <b>Review order →</b>`;
}
function totals() {
  const subtotal =
    Math.round(cart.reduce((s, i) => s + dish(i.id).price * i.qty, 0) * 100) /
    100;
  const tax = Math.round(subtotal * (profile.taxRate ?? 5)) / 100;
  return {
    subtotal,
    tax,
    taxRate: profile.taxRate ?? 5,
    total: subtotal + tax,
  };
}
function summary({ subtotal, tax, total, service, taxRate = 5 }) {
  return `<div class="bill"><div class="row">Subtotal <span>${money(subtotal)}</span></div>${taxRate ? '<div class="row">GST (' + taxRate + "%) <span>" + money(tax) + "</span></div>" : ""}${service ? '<div class="row">Service ' + money(service) + "</div>" : ""}<strong class="row">Total <span>${money(total)}</span></strong></div>`;
}
document.addEventListener("click", (e) => {
  const detail = e.target.closest("[data-detail]");
  if (detail) {
    const i = dish(detail.dataset.detail);
    sheet(
      `${image(i)}<small>${labels(i)}</small><h2>${esc(i.name)}</h2><p>${esc(i.desc)}</p><p>${esc([i.prepTime, i.calories].filter(Boolean).join(" · "))}</p><p>Allergens — ${esc(i.allergens?.join(", ") || "Ask the staff for details")}</p><div class="row">${money(i.price)}${stepper(i)}</div>`,
    );
  }
  const change = e.target.dataset.change;
  if (!change || pending) return;
  const id = e.target.parentElement.dataset.id;
  let line = cart.find((c) => c.id === id);
  if (!line) {
    line = { id, qty: 0 };
    cart.push(line);
  }
  line.qty += Number(change);
  cart = cart.filter((i) => i.qty > 0);
  store(cartKey(), cart);
  document.querySelectorAll(".step").forEach((s) => {
    if (s.dataset.id === id) s.outerHTML = stepper(dish(id));
  });
  basket();
  if ($("#lines") && dialog.open) updateLines();
  else if (dialog.open) dialog.close();
});
function updateLines() {
  if (!cart.length) {
    dialog.close();
    return;
  }
  $("#lines").innerHTML =
    cart
      .map(
        (c) =>
          `<div class="row"><div>${esc(dish(c.id).name)}<br><b>${money(dish(c.id).price * c.qty)}</b></div>${stepper(dish(c.id))}</div>`,
      )
      .join("") + summary(totals());
}
function review() {
  if (!table) return selectTable(review);
  sheet(
    `<small>${pickup() ? "Counter pickup" : "Table " + table}</small><h2>Your order</h2><div id="lines"></div>${codeField()}<details class="preferences"><summary>Add a name or kitchen note</summary><label>Name (optional)<input id="guest" maxlength="80"></label><label>Kitchen notes (optional)<textarea id="notes" maxlength="500" placeholder="For example, less chilli"></textarea></label></details>${profile.online ? '<label>Payment<select id="method"><option value="counter">Pay at counter</option><option value="online">Pay online · Razorpay</option></select></label>' : pickup() ? "<p>Pay at the counter when you collect your order.</p>" : "<p>Pay at the counter after your meal.</p>"}<p><a href="policies.html" target="_blank" rel="noopener">Privacy, terms and refunds</a></p><button id="place" class="btn">Send to kitchen →</button>`,
  );
  updateLines();
  if ($("#method"))
    $("#method").onchange = () =>
      ($("#place").textContent =
        $("#method").value === "online"
          ? "Continue to payment →"
          : "Send to kitchen →");
  $("#place").onclick = place;
}
async function place() {
  if (pending) return;
  lock(true);
  const data = {
    table,
    restaurant,
    items: cart.map((i) => ({ ...i, price: dish(i.id).price })),
    customer: $("#guest").value,
    notes: $("#notes").value,
    online: $("#method")?.value === "online",
  };
  const fingerprint = JSON.stringify(data);
  let attempt = read("attempt" + cartKey());
  if (attempt?.fingerprint !== fingerprint) {
    attempt = {
      fingerprint,
      id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
    };
    store("attempt" + cartKey(), attempt);
  }
  $("#place").textContent = "Sending…";
  try {
    const order = await api("orders", {
      ...data,
      code: seatCode(),
      requestId: attempt.id,
    });
    if (!order.id) throw new Error();
    store("last" + cartKey(), order.id);
    store(cartKey(), []);
    store("attempt" + cartKey(), null);
    location.replace(url("order-status", order.id));
  } catch (err) {
    $("#error").textContent =
      /^(Menu changed|Ask staff|Check order|Online payments)/.test(err.message)
        ? err.message
        : "Order unconfirmed. Retry without changing your order, or ask staff.";
    lock(false);
    $("#place").textContent = "Try again";
  }
}
async function checkout(id) {
  const pay = $("#pay");
  pay.disabled = true;
  const error = $("#pay-error");
  error.textContent = "Opening secure checkout…";
  try {
    const config = await api("payments/start", { restaurant, id });
    if (config.complete) {
      location.reload();
      return;
    }
    if (!window.Razorpay)
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = resolve;
        script.onerror = () =>
          reject(Error("Could not load Razorpay. Check your connection."));
        document.head.appendChild(script);
      });
    error.textContent = "";
    const payment = new window.Razorpay({
      ...config,
      theme: { color: "#b83e11" },
      modal: {
        ondismiss: () => {
          pay.disabled = false;
          error.textContent =
            "Checkout closed. Your order has not yet been sent.";
        },
      },
      handler: async (result) => {
        error.textContent = "Confirming payment…";
        try {
          await api("payments/confirm", { restaurant, id, ...result });
          location.reload();
        } catch {
          error.textContent =
            "Waiting for confirmation. If charged, do not pay again. Show staff your payment ID " +
            result.razorpay_payment_id +
            ".";
        }
      },
    });
    payment.open();
  } catch (e) {
    error.textContent = e.message;
    pay.disabled = false;
  }
}
async function track() {
  let previous, signature, stream, timer;
  const id = params.get("order");
  const query = new URLSearchParams({ restaurant, order: id });
  function renderOrder(order) {
    const state = JSON.stringify([order.status, order.refund, order.paidAt]);
    if (signature === state) return;
    if (dialog.open && $("#share")) dialog.close();
    signature = state;
    if (order.status === "awaiting_payment") {
      content.innerHTML = `<article class="receipt"><small>${esc(locationName(order))} · ${esc(profile.name)}</small><h1>Complete payment</h1>
 <p>Your ticket goes to the kitchen once Razorpay confirms payment.</p>
 ${order.items.map((i) => '<div class="row">' + i.qty + " × " + esc(i.name) + "<span>" + money(i.price * i.qty) + "</span></div>").join("")}
 ${summary(order)}
 ${order.merchant.startsWith("rzp_test_") ? "<p>Test mode · No real money will be collected.</p>" : ""}
 <button class="btn" id="pay">Pay ${money(order.total)} with Razorpay →</button><button id="recheck">Already paid? Check status</button><p id="pay-error" role="status"></p>
 <a href="${url("menu")}">Back to menu</a></article>`;
      $("#pay").onclick = () => checkout(id);
      $("#recheck").onclick = async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
          renderOrder(await api("payments/recheck", { restaurant, id }));
        } catch (e) {
          if ($("#pay-error")) $("#pay-error").textContent = e.message;
        } finally {
          button.disabled = false;
        }
      };
      previous = order.status;
      return;
    }
    {
      table = order.table;
      tools();
      const stages = {
        pending: "Order received",
        preparing: "In the kitchen",
        ready: order.pickup ? "Ready to collect" : "Ready to serve",
        served: order.pickup ? "Collected" : "Served",
        cancelled: "Cancelled",
      };
      content.innerHTML = `<article class="receipt"><small>${esc(profile.name)}</small><div class="number">${esc(locationName(order))}</div><h1 aria-live="polite">${stages[order.status]}</h1><ol style="${order.status === "cancelled" ? "display:none" : ""}" class="timeline" aria-label="Order progress">${[
        "Received",
        "Cooking",
        "Ready",
        order.pickup ? "Collected" : "Served",
      ]
        .map((label, index) => {
          const current = Object.keys(stages).indexOf(order.status);
          return `<li class="${index <= current ? "reached" : ""}" ${index === current ? 'aria-current="step"' : ""}>${label}</li>`;
        })
        .join("")}</ol>
 <p>${esc(order.seller?.address)}</p><p>Invoice #${esc(order.invoice || order.id.slice(-6))} · ${new Date(order.timestamp).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</p>
 ${order.items.map((i) => '<div class="row"><span>' + i.qty + " × " + esc(i.name) + "</span>" + money(i.qty * i.price) + "</div>").join("")}
 <p>${esc(order.notes)}</p>${summary(order)}<p>${esc(order.paymentMethod)} ${order.refund ? " · Refund " + esc(order.refund) : ""}</p>
 <div class="actions"><button type="button" id="share">Share on WhatsApp ↗</button><a class="btn" href="${url("menu")}">Back to menu</a><button id="print">Print invoice</button></div></article>`;
      $("#share").onclick = () => {
        const message = [
          order.seller?.name || profile.name,
          locationName(order) +
            " · Invoice #" +
            (order.invoice || order.id.slice(-6)),
          new Date(order.timestamp).toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
          }) + " IST",
          stages[order.status],
          "",
          ...order.items.map(
            (i) => i.qty + " × " + i.name + " — " + money(i.price * i.qty),
          ),
          ...(order.tax ? ["GST " + money(order.tax)] : []),
          "Total " + money(order.total),
          order.paymentMethod,
          order.refund ? "Refund " + order.refund : "",
          "Summary only · Already ordered via Scan2Serve",
        ].join("\n");
        const target =
          "https://wa.me/" +
          (profile.whatsapp || "") +
          "?text=" +
          encodeURIComponent(message);
        sheet(
          "<h2>Share summary</h2><p>" +
            (profile.whatsapp
              ? "Venue WhatsApp · +" + esc(profile.whatsapp)
              : "Choose a contact in WhatsApp") +
            '</p><pre class="preview">' +
            esc(message) +
            '</pre><a class="send" rel="noopener noreferrer" target="_blank" href="' +
            esc(target) +
            '">Open WhatsApp ↗</a><button id="copy">Copy summary</button><p>Review and tap Send in WhatsApp. No new order will be placed.</p>',
        );
        $("#copy").onclick = async () => {
          try {
            await navigator.clipboard.writeText(message);
            $("#copy").textContent = "Copied";
          } catch {
            $("#error").textContent = "Select the summary to copy it.";
          }
        };
      };
      $("#print").onclick = () => print();
      previous = order.status;
    }

    if (previous === "served") stop();
  }
  async function refresh() {
    try {
      renderOrder(await api("orders/" + encodeURIComponent(id) + "?" + query));
    } catch {
      if (!previous)
        content.innerHTML =
          '<p>Unable to load this order. Check the link or contact staff.</p><a href="' +
          url("menu") +
          '">Back to menu</a>';
      else notice("Connection lost. Retrying…");
    }
  }
  function stop() {
    stream?.close();
    stream = null;
    clearInterval(timer);
    timer = null;
  }
  function fallback() {
    if (!timer && !document.hidden && previous !== "served")
      timer = setInterval(refresh, 5000);
  }
  function watch() {
    if (stream || document.hidden || previous === "served") return;
    if (!window.EventSource) return fallback();
    stream = new EventSource("/api/live?" + query);
    stream.onmessage = (e) => {
      clearInterval(timer);
      timer = null;
      renderOrder(JSON.parse(e.data));
    };
    stream.onerror = fallback;
  }
  await refresh();
  watch();
  document.addEventListener("visibilitychange", () =>
    document.hidden ? stop() : watch(),
  );
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", watch);
}
async function start() {
  try {
    profile = await api("restaurants/" + encodeURIComponent(restaurant));
    if (["cafe", "canteen"].includes(profile.venue)) {
      table = "pickup";
      document.body.classList.add("pickup");
      const code = location.hash.slice(1);
      if (/^\d{8}$/.test(code)) {
        store("seat" + cartKey(), code);
        history.replaceState(null, "", location.pathname + location.search);
      }
    }
    document.title = profile.name + " · Scan2Serve";
    menu = profile.menu;
    dishes = Object.values(menu).flatMap((c) => c.items);
    if (profile.logo && profile.logo !== "assets/logo.png") {
      const logo = new Image(38, 38);
      logo.src = profile.logo;
      logo.className = "restaurant-icon";
      logo.alt = "";
      logo.onerror = () => logo.remove();
      $(".brand").prepend(logo);
    }
    if (profile.themeColor)
      document.documentElement.style.setProperty("--brand", profile.themeColor);
    if (page === "restaurant") overview();
    if (page === "menu") openMenu();
    if (page === "order-status") await track();
  } catch {
    content.innerHTML =
      '<h2>Restaurant unavailable</h2><p>Check your connection or scan the table code again.</p><button onclick="location.reload()">Retry</button>';
  }
}
start();
