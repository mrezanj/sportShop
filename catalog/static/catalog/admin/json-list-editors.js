(() => {
  "use strict";

  const styles = {
    wrapper: "margin:10px 0;max-width:900px",
    table: "width:100%;border-collapse:collapse;table-layout:fixed",
    cell: "padding:7px;border:1px solid var(--border-color,#ddd);vertical-align:middle",
    input: "box-sizing:border-box;width:100%;min-width:0;padding:8px;border:1px solid var(--border-color,#bbb);border-radius:4px;background:var(--body-bg,#fff);color:var(--body-fg,#222)",
    button: "margin-top:8px;padding:6px 12px;border:1px solid var(--button-bg,#417690);border-radius:4px;background:var(--button-bg,#417690);color:var(--button-fg,#fff);cursor:pointer",
    remove: "padding:5px 9px;border:1px solid #ba2121;border-radius:4px;background:transparent;color:#ba2121;cursor:pointer",
    hint: "margin:5px 0;color:var(--body-quiet-color,#666);font-size:12px",
    error: "margin-top:6px;color:#ba2121;font-size:12px"
  };

  function element(tag, css, text) {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function bindAttributes(field) {
    if (field.dataset.jsonRowsBound) return;
    field.dataset.jsonRowsBound = "1";
    const wrapper = element("div", styles.wrapper);
    const table = element("table", styles.table);
    const head = element("thead");
    const headRow = element("tr");
    ["کلید", "مقدار", "حذف"].forEach((label, index) => {
      const th = element("th", styles.cell, label);
      th.scope = "col";
      if (index === 2) th.style.width = "65px";
      headRow.appendChild(th);
    });
    head.appendChild(headRow);
    const body = element("tbody");
    table.append(head, body);
    const add = element("button", styles.button, "+ افزودن ویژگی");
    add.type = "button";
    const hint = element("div", styles.hint, "برای هر ویژگی یک کلید و مقدار وارد کنید؛ هر ردیف معادل یک ویژگی سفارشی است.");
    const error = element("div", styles.error);
    error.hidden = true;
    wrapper.append(hint, table, add, error);
    field.insertAdjacentElement("afterend", wrapper);

    let initial;
    try {
      initial = field.value.trim() ? JSON.parse(field.value) : {};
      if (!initial || Array.isArray(initial) || typeof initial !== "object") throw new Error("invalid object");
    } catch (_) {
      initial = {};
      error.textContent = "مقدار JSON قبلی معتبر نیست؛ لطفاً مقادیر را بررسی کنید.";
      error.hidden = false;
    }

    function addRow(key = "", value = "", originalType = "string", originalValue = "") {
      const row = element("tr");
      const keyCell = element("td", styles.cell);
      const valueCell = element("td", styles.cell);
      const removeCell = element("td", styles.cell);
      const keyInput = element("input", styles.input);
      keyInput.type = "text";
      keyInput.placeholder = "مثلاً material";
      keyInput.value = key;
      keyInput.setAttribute("aria-label", "کلید ویژگی");
      const valueInput = element("input", styles.input);
      valueInput.type = "text";
      valueInput.placeholder = "مثلاً پلی‌استر";
      valueInput.value = value;
      valueInput.setAttribute("aria-label", "مقدار ویژگی");
      valueInput.dataset.originalType = originalType;
      valueInput.dataset.originalValue = originalValue;
      valueInput.dataset.originalText = value;
      const remove = element("button", styles.remove, "حذف");
      remove.type = "button";
      remove.addEventListener("click", () => {
        row.remove();
        sync();
      });
      [keyInput].forEach(input => input.addEventListener("input", sync));
      valueInput.addEventListener("input", sync);
      keyCell.appendChild(keyInput);
      valueCell.appendChild(valueInput);
      removeCell.appendChild(remove);
      row.append(keyCell, valueCell, removeCell);
      body.appendChild(row);
      return row;
    }

    Object.entries(initial).forEach(([key, value]) => {
      const type = value === null ? "null" : typeof value;
      addRow(key, value === null ? "null" : String(value), type, JSON.stringify(value));
    });
    if (!body.children.length) addRow();

    function sync() {
      const result = {};
      const rows = Array.from(body.querySelectorAll("tr"));
      let invalid = "";
      rows.forEach(row => {
        const inputs = row.querySelectorAll("input");
        const key = inputs[0].value.trim();
        const value = inputs[1].value;
        if (!key && !value.trim()) return;
        if (!key || !value.trim()) {
          invalid = "هر ردیف باید هم کلید و هم مقدار داشته باشد.";
          return;
        }
        if (Object.prototype.hasOwnProperty.call(result, key)) {
          invalid = "کلید تکراری مجاز نیست: " + key;
          return;
        }
        let parsedValue = value;
        if (value === inputs[1].dataset.originalText && inputs[1].dataset.originalValue) {
          try { parsedValue = JSON.parse(inputs[1].dataset.originalValue); } catch (_) {}
        }
        result[key] = parsedValue;
      });
      error.textContent = invalid;
      error.hidden = !invalid;
      field.value = JSON.stringify(result);
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }

    field.form?.addEventListener("submit", event => {
      sync();
      if (!error.hidden) {
        event.preventDefault();
        error.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });

    add.addEventListener("click", () => {
      const row = addRow();
      row.querySelector("input").focus();
      sync();
    });
    field.addEventListener("input", () => {
      // Keep the source field authoritative if browser autofill or external scripts update it.
      try {
        const value = JSON.parse(field.value || "{}");
        if (value && typeof value === "object" && !Array.isArray(value)) error.hidden = true;
      } catch (_) {}
    });
    sync();
    field.style.display = "none";
  }

  function bindGoals(field) {
    if (field.dataset.jsonRowsBound) return;
    field.dataset.jsonRowsBound = "1";
    const wrapper = element("div", styles.wrapper);
    const list = element("div");
    const add = element("button", styles.button, "+ افزودن هدف مصرف");
    add.type = "button";
    const hint = element("div", styles.hint, "هر هدف مصرف را در یک ردیف جداگانه وارد کنید.");
    wrapper.append(hint, list, add);
    field.insertAdjacentElement("afterend", wrapper);

    let goals;
    try {
      goals = field.value.trim() ? JSON.parse(field.value) : [];
      if (!Array.isArray(goals) || goals.some(goal => typeof goal !== "string")) throw new Error("invalid list");
    } catch (_) {
      goals = [];
      const error = element("div", styles.error, "مقدار قبلی اهداف مصرف معتبر نیست؛ لطفاً آن را بررسی کنید.");
      wrapper.appendChild(error);
    }

    function sync() {
      field.value = JSON.stringify(Array.from(list.querySelectorAll("input"))
        .map(input => input.value.trim()).filter(Boolean));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function addRow(value = "") {
      const row = element("div", "display:flex;gap:8px;align-items:center;margin:7px 0");
      const input = element("input", styles.input);
      input.type = "text";
      input.placeholder = "مثلاً افزایش حجم عضلانی";
      input.value = value;
      input.setAttribute("aria-label", "هدف مصرف");
      input.addEventListener("input", sync);
      const remove = element("button", styles.remove, "حذف");
      remove.type = "button";
      remove.addEventListener("click", () => {
        row.remove();
        sync();
      });
      row.append(input, remove);
      list.appendChild(row);
      return row;
    }

    goals.forEach(goal => addRow(goal));
    if (!list.children.length) addRow();
    add.addEventListener("click", () => {
      const row = addRow();
      row.querySelector("input").focus();
      sync();
    });
    sync();
    field.style.display = "none";
  }

  function scan(root) {
    const attributeSelector = 'textarea[name="attributes"], textarea[name$="-attributes"]';
    const goalsSelector = 'textarea[name="consumption_goals"]';

    if (root.matches && root.matches(attributeSelector)) bindAttributes(root);
    if (root.matches && root.matches(goalsSelector)) bindGoals(root);
    root.querySelectorAll?.(attributeSelector).forEach(bindAttributes);
    root.querySelectorAll?.(goalsSelector).forEach(bindGoals);
  }

  function init() {
    scan(document);
    const observer = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === Node.ELEMENT_NODE) scan(node);
      }));
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
