/* Optional services. Empty configuration keeps the existing email-draft flow. */
(() => {
  "use strict";

  const config = document.currentScript.dataset;
  const formId = config.basinFormId || "";
  const token = config.cloudflareToken || "";

  if (/^[a-f0-9]{32}$/i.test(token) &&
      location.protocol === "https:" && location.hostname === "jkgdreams.com") {
    const beacon = document.createElement("script");
    beacon.type = "module";
    // Cloudflare documents the URL token for dynamically inserted tags.
    beacon.src = "https://static.cloudflareinsights.com/beacon.min.js?token=" + token;
    document.head.append(beacon);
  }

  const form = document.getElementById("bf");
  if (!form || !/^[a-z0-9]+$/i.test(formId)) return;

  const button = form.querySelector('button[type="submit"]');
  const status = document.getElementById("inquiry-status");
  const error = document.getElementById("f-err");
  const intro = document.querySelector("#get-in-touch .sub");
  const deliveryNote = form.querySelector(".go small");
  const endpoint = "https://usebasin.com/f/" + formId;
  let pending = false;
  let useEmailDraft = false;
  const fallback = document.createElement("button");
  fallback.type = "button";
  fallback.className = "btn btn-line";
  fallback.textContent = "Prepare an email instead";
  const fallbackRow = document.createElement("div");
  fallbackRow.hidden = true;
  fallbackRow.append(fallback);
  status.after(fallbackRow);

  fallback.addEventListener("click", () => {
    if (pending) return;
    useEmailDraft = true;
    try {
      // This dispatches submit synchronously; the original handler then prepares the current brief.
      form.requestSubmit();
    } finally {
      useEmailDraft = false;
    }
  });

  button.textContent = "Send inquiry";
  intro.textContent = "Send a short brief here. We’ll reply by email.";
  deliveryNote.textContent = "Basin processes this form for JKG Dreams. Please don’t include sensitive information.";

  form.addEventListener("submit", async (event) => {
    if (useEmailDraft) return;
    event.preventDefault();
    event.stopImmediatePropagation(); // The original draft handler is the unconfigured fallback.
    if (pending) return;
    error.textContent = "";
    fallbackRow.hidden = true;
    status.hidden = true;
    status.textContent = "";

    const fields = ["name", "email", "about", "org", "when", "link"];
    const required = [["name", 120], ["email", 254], ["about", 5000]];
    const data = new FormData();
    for (const [field, max] of required) {
      const input = form.elements.namedItem(field);
      const value = input.value.trim();
      if (!value || value.length > max || (field === "email" && !input.validity.valid)) {
        error.textContent = field === "email" ? "Enter a valid email address we can reply to."
          : field === "name" ? "Enter your name (up to 120 characters)."
          : "Enter a project brief (up to 5,000 characters).";
        input.focus();
        return;
      }
    }

    for (const field of fields) {
      const value = form.elements.namedItem(field).value.trim();
      if (value.length > 5000) {
        error.textContent = "Please shorten the highlighted field before sending.";
        form.elements.namedItem(field).focus();
        return;
      }
      if (value) data.append(field, value);
    }
    const kinds = Array.from(form.querySelectorAll('[name="kind"]:checked'), (input) => input.value);
    if (kinds.length) data.append("kind", kinds.join(", "));

    pending = true;
    button.disabled = true;
    status.hidden = false;
    status.textContent = "Sending your inquiry…";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: data,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "strict-origin",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Basin did not accept the inquiry");
      form.reset();
      try { localStorage.removeItem("jkg-brief-draft"); } catch {}
      status.textContent = "Inquiry sent. We’ll reply to the email address you provided.";
    } catch {
      status.hidden = true;
      status.textContent = "";
      error.textContent = "We couldn’t confirm delivery. Your brief is still here. You can prepare an email with what you entered.";
      fallbackRow.hidden = false;
    } finally {
      clearTimeout(timeout);
      pending = false;
      button.disabled = false;
    }
  }, { capture: true });
})();
