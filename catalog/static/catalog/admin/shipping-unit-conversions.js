(() => {
  const configs = [
    { suffix: "shipping_weight_grams", divisor: 1000, unit: "کیلوگرم" },
    { suffix: "included_weight_grams", divisor: 1000, unit: "کیلوگرم" },
    { suffix: "additional_weight_step_grams", divisor: 1000, unit: "کیلوگرم" },
    { suffix: "shipping_length_cm", divisor: 100, unit: "متر" },
    { suffix: "shipping_width_cm", divisor: 100, unit: "متر" },
    { suffix: "shipping_height_cm", divisor: 100, unit: "متر" },
    { suffix: "threshold_cm", divisor: 100, unit: "متر" },
  ];
  const format = (value) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 }).format(value);

  function bind(input, config) {
    if (input.dataset.unitConversionBound) return;
    input.dataset.unitConversionBound = "1";

    const helper = document.createElement("div");
    helper.className = "admin-unit-conversion-hint";
    helper.style.cssText = [
      "display:none",
      "margin-top:5px",
      "max-width:100%",
      "white-space:normal",
      "overflow-wrap:anywhere",
      "color:#0f766e",
      "font-size:12px",
      "font-weight:500",
      "line-height:1.6",
    ].join(";");
    helper.setAttribute("aria-live", "polite");

    // Keep the hint inside the same table cell/field container as its input.
    input.insertAdjacentElement("afterend", helper);

    const update = () => {
      const raw = input.value.trim();
      const value = raw === "" ? NaN : Number(raw);
      if (!Number.isFinite(value) || value <= 0) {
        helper.textContent = "";
        helper.style.display = "none";
        return;
      }
      helper.textContent = "معادل " + format(value / config.divisor) + " " + config.unit;
      helper.style.display = "block";
    };

    input.addEventListener("input", update);
    input.addEventListener("change", update);
    update();
  }

  function scan(root) {
    configs.forEach((config) => {
      root.querySelectorAll('input[name$="' + config.suffix + '"]').forEach((input) => bind(input, config));
    });
  }

  function init() {
    scan(document);
    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) scan(node);
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();