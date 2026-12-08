// Rails 版の app/assets/javascripts/application.js と各 view の <script> をまとめたもの。
// CSP で inline script を禁止しているので、ここから data 属性を見て初期化する。
(() => {
  const formatYen = (value) => `¥${new Intl.NumberFormat("ja-JP").format(value)}`;

  const initializeMenuTree = () => {
    const menuTree = document.querySelector("[data-menu-tree]");
    const menuToggle = menuTree?.querySelector("[data-menu-toggle]");
    const menuPanel = menuTree?.querySelector(".menu-tree-panel");
    if (!menuTree || !menuToggle || !menuPanel) return;

    const closeMenu = () => {
      menuPanel.hidden = true;
      menuToggle.setAttribute("aria-expanded", "false");
    };
    const openMenu = () => {
      menuPanel.hidden = false;
      menuToggle.setAttribute("aria-expanded", "true");
    };

    menuToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      if (menuPanel.hidden) openMenu();
      else closeMenu();
    });
    menuPanel.addEventListener("click", (event) => event.stopPropagation());
    document.addEventListener("click", (event) => {
      if (!menuTree.contains(event.target)) closeMenu();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeMenu();
    });
  };

  const initializeClickableRows = () => {
    document.querySelectorAll("[data-href]").forEach((element) => {
      element.addEventListener("click", (event) => {
        if (event.target.closest("a, button, input, select, textarea, label")) return;
        window.location.href = element.dataset.href;
      });
      element.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          window.location.href = element.dataset.href;
        }
      });
    });
  };

  const initializeConfirmations = () => {
    document.querySelectorAll("form[data-confirm]").forEach((form) => {
      form.addEventListener("submit", (event) => {
        if (!window.confirm(form.dataset.confirm)) event.preventDefault();
      });
    });
  };

  const initializeSubmitLabels = () => {
    document.querySelectorAll("form [data-submits-with]").forEach((button) => {
      button.form?.addEventListener("submit", () => {
        if (button.tagName === "INPUT") button.value = button.dataset.submitsWith;
        else button.textContent = button.dataset.submitsWith;
        // disabled にすると name/value が送られないので、送信後に無効化する
        setTimeout(() => { button.disabled = true; }, 0);
      });
    });
  };

  const initializeOrderTabs = () => {
    const tabs = document.querySelectorAll("[data-order-tab]");
    const panels = document.querySelectorAll("[data-order-panel]");
    if (!tabs.length) return;

    const activate = (formType) => {
      tabs.forEach((tab) => {
        const active = tab.dataset.orderTab === formType;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", active ? "true" : "false");
      });
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.orderPanel !== formType;
      });
    };

    tabs.forEach((tab) => tab.addEventListener("click", () => activate(tab.dataset.orderTab)));
  };

  const initializeOrderForm = () => {
    const container = document.querySelector("[data-order-form]");
    if (!container) return;

    const formTypeChoices = Array.from(container.querySelectorAll("[data-form-type-choice]"));
    const quantityCalcInputs = Array.from(container.querySelectorAll("[data-quantity-calc-input]"));
    const totalQuantityDisplay = container.querySelector("[data-total-quantity-display]");
    const totalAmountDisplay = container.querySelector("[data-total-amount-display]");
    const searchInput = container.querySelector("[data-fellowship-search-input]");
    const hiddenFellowshipInput = container.querySelector("[data-fellowship-search-target='hidden']");
    const originalFellowshipId = container.querySelector("[data-original-fellowship-id]")?.value || "";
    const originalFellowshipCode = container.querySelector("[data-original-fellowship-code]")?.value || "";
    const searchResults = container.querySelector("[data-fellowship-results]");
    const selectedFellowship = container.querySelector("[data-selected-fellowship]");
    const unitPrices = JSON.parse(container.dataset.unitPrices || "{}");

    const renderSelection = (item) => {
      selectedFellowship.replaceChildren();
      if (item) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "search-result active";
        button.textContent = `${item.code} ${item.name}`;
        selectedFellowship.appendChild(button);
      } else {
        const span = document.createElement("span");
        span.textContent = "未選択";
        selectedFellowship.appendChild(span);
      }
    };

    const selectedFormType = () => formTypeChoices.find((input) => input.checked)?.value || "";
    const unitPrice = () => Number(unitPrices[selectedFormType()] || totalAmountDisplay?.dataset.unitPrice || 0);

    const updateTotalQuantity = () => {
      if (!totalQuantityDisplay || quantityCalcInputs.length < 2) return;
      const [startInput, endInput] = quantityCalcInputs;
      const start = Number(startInput.value);
      const end = Number(endInput.value);

      if (startInput.value === "" || endInput.value === "" || Number.isNaN(start) || Number.isNaN(end)) {
        totalQuantityDisplay.textContent = "未計算";
        if (totalAmountDisplay) totalAmountDisplay.textContent = "未計算";
        return;
      }

      const quantity = end - start + 1;
      totalQuantityDisplay.textContent = `${quantity} 本`;
      if (totalAmountDisplay) totalAmountDisplay.textContent = formatYen(quantity * unitPrice());
    };

    let lastSearchToken = 0;
    searchInput?.addEventListener("input", async () => {
      const query = searchInput.value.trim();
      hiddenFellowshipInput.value = "";
      renderSelection(null);

      if (query.replace(/\D/g, "").length < 2 && query.length < 2) {
        searchResults.replaceChildren();
        return;
      }

      const searchToken = ++lastSearchToken;
      const response = await fetch(`${container.dataset.fellowshipsUrl}?query=${encodeURIComponent(query)}`, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok || searchToken !== lastSearchToken) return;

      const items = await response.json();
      searchResults.replaceChildren();
      items.forEach((item) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "search-result";
        button.textContent = `${item.code} ${item.name}`;
        button.addEventListener("click", () => {
          hiddenFellowshipInput.value = item.id;
          searchInput.value = item.code;
          renderSelection(item);
          searchResults.replaceChildren();
        });
        searchResults.appendChild(button);
      });
    });

    formTypeChoices.forEach((input) => input.addEventListener("change", updateTotalQuantity));
    quantityCalcInputs.forEach((input) => input.addEventListener("input", updateTotalQuantity));
    container.querySelector("form")?.addEventListener("submit", () => {
      if (!hiddenFellowshipInput.value && originalFellowshipId && searchInput.value === originalFellowshipCode) {
        hiddenFellowshipInput.value = originalFellowshipId;
      }
    });
    updateTotalQuantity();
  };

  const selectOnFocus = (input) => {
    input.addEventListener("focus", () => input.select());
    input.addEventListener("click", () => input.select());
  };

  const initializePreEventReport = () => {
    const container = document.querySelector("[data-pre-event-report]");
    if (!container) return;

    const rows = container.querySelectorAll("tbody tr");
    const update = () => {
      let totalSales = 0;
      let totalSeiin = 0;
      let totalMiroku = 0;

      rows.forEach((row) => {
        const quantity = parseInt(row.querySelector("[data-quantity-input]").value, 10) || 0;
        const sales = quantity * (parseInt(row.dataset.unitPrice, 10) || 0);
        const seiin = quantity * (parseInt(row.dataset.refundUnit, 10) || 0);
        const miroku = quantity * (parseInt(row.dataset.mirokuUnit, 10) || 0);
        row.querySelector("[data-sales-display]").textContent = formatYen(sales);
        row.querySelector("[data-seiin-amount-display]").textContent = formatYen(seiin);
        row.querySelector("[data-miroku-amount-display]").textContent = formatYen(miroku);
        totalSales += sales;
        totalSeiin += seiin;
        totalMiroku += miroku;
      });

      container.querySelector("[data-total-sales]").textContent = formatYen(totalSales);
      container.querySelector("[data-total-seiin]").textContent = formatYen(totalSeiin);
      container.querySelector("[data-total-miroku]").textContent = formatYen(totalMiroku);
    };

    container.querySelectorAll("[data-quantity-input]").forEach((input) => {
      input.addEventListener("input", update);
      selectOnFocus(input);
    });
    update();
  };

  const initializeProxyInventoryReport = () => {
    const container = document.querySelector("[data-proxy-inventory-report]");
    if (!container) return;

    const rows = container.querySelectorAll(".proxy-report-table tbody tr");
    const preEventSales = parseInt(container.dataset.preEventSales, 10) || 0;
    const preEventSeiin = parseInt(container.dataset.preEventSeiin, 10) || 0;
    const preEventMiroku = parseInt(container.dataset.preEventMiroku, 10) || 0;
    const formatNumber = (amount) => (amount ? amount.toLocaleString("en-US") : "");
    const setText = (selector, value) => {
      const element = container.querySelector(selector);
      if (element) element.textContent = value;
    };

    const update = () => {
      let proxySales = 0;
      let proxySeiin = 0;
      let proxyMiroku = 0;

      rows.forEach((row) => {
        const input = row.querySelector("[data-quantity-input]");
        const rawQuantity = input ? input.value.trim() : row.dataset.quantity;
        const quantity = rawQuantity === "" ? null : Math.max(parseInt(rawQuantity, 10) || 0, 0);
        const unitPrice = parseInt(row.dataset.unitPrice, 10) || 0;
        const refundUnitRaw = row.dataset.refundUnit;
        const mirokuUnitRaw = row.dataset.mirokuUnit;

        const sales = quantity === null ? null : quantity * unitPrice;
        const seiin = quantity === null || refundUnitRaw === "" ? null : quantity * (parseInt(refundUnitRaw, 10) || 0);
        const miroku = quantity === null || mirokuUnitRaw === "" ? null : quantity * (parseInt(mirokuUnitRaw, 10) || 0);

        row.querySelector("[data-sales-display]").textContent = formatNumber(sales);
        row.querySelector("[data-seiin-amount-display]").textContent = formatNumber(seiin);
        row.querySelector("[data-miroku-amount-display]").textContent = formatNumber(miroku);

        proxySales += sales || 0;
        proxySeiin += seiin || 0;
        proxyMiroku += miroku || 0;
      });

      setText("[data-proxy-total-sales]", formatYen(proxySales));
      setText("[data-proxy-total-seiin]", formatYen(proxySeiin));
      setText("[data-proxy-total-miroku]", formatYen(proxyMiroku));
      setText("[data-grand-total-sales]", formatYen(proxySales + preEventSales));
      setText("[data-grand-total-seiin]", formatYen(proxySeiin + preEventSeiin));
      setText("[data-grand-total-miroku]", formatYen(proxyMiroku + preEventMiroku));
    };

    container.querySelectorAll("[data-quantity-input]").forEach((input) => {
      input.addEventListener("input", update);
      selectOnFocus(input);
    });
    update();
  };

  const initialize = () => {
    initializeMenuTree();
    initializeClickableRows();
    initializeConfirmations();
    initializeSubmitLabels();
    initializeOrderTabs();
    initializeOrderForm();
    initializePreEventReport();
    initializeProxyInventoryReport();
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize);
  else initialize();
})();
