(() => {
  "use strict";

  const DEFAULT_SETTINGS = {
    enabled: true,
    rules: [
      {
        id: "default-pause",
        type: "name_regex",
        pattern: "\\u23F8\\uFE0F?",
        label: "⏸️",
        enabled: true,
      },
    ],
  };

  const TYPE_LABELS = {
    handle: "ID",
    name_text: "名前",
    name_regex: "正規表現",
  };

  const RESERVED_PATHS = new Set([
    "home",
    "explore",
    "notifications",
    "messages",
    "search",
    "settings",
    "i",
    "compose",
    "tos",
    "privacy",
  ]);

  const globalToggle = document.getElementById("global-enabled");
  const addForm = document.getElementById("add-form");
  const ruleTypeSelect = document.getElementById("rule-type");
  const rulePatternInput = document.getElementById("rule-pattern");
  const formError = document.getElementById("form-error");
  const rulesList = document.getElementById("rules-list");
  const resetBtn = document.getElementById("reset-btn");

  let settings = structuredClone(DEFAULT_SETTINGS);

  function saveSettings(next) {
    settings = next;
    chrome.storage.sync.set(settings, render);
  }

  function showError(msg) {
    formError.textContent = msg;
    formError.hidden = !msg;
  }

  function render() {
    globalToggle.checked = settings.enabled;
    rulesList.innerHTML = "";

    for (const rule of settings.rules) {
      const li = document.createElement("li");
      li.className = "rule-item";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = rule.enabled;
      checkbox.addEventListener("change", () => {
        rule.enabled = checkbox.checked;
        saveSettings(settings);
      });

      const badge = document.createElement("span");
      badge.className = "rule-badge";
      badge.dataset.type = rule.type;
      badge.textContent = TYPE_LABELS[rule.type] || rule.type;

      const text = document.createElement("span");
      text.className = "rule-text";
      const display = rule.label || rule.pattern;
      text.textContent = rule.type === "handle" ? `@${display}` : display;
      text.title = rule.pattern;

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "rule-delete";
      delBtn.textContent = "×";
      delBtn.title = "削除";
      delBtn.addEventListener("click", () => {
        settings.rules = settings.rules.filter((r) => r.id !== rule.id);
        saveSettings(settings);
      });

      li.append(checkbox, badge, text, delBtn);
      rulesList.appendChild(li);
    }
  }

  globalToggle.addEventListener("change", () => {
    settings.enabled = globalToggle.checked;
    saveSettings(settings);
  });

  addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    showError("");

    const type = ruleTypeSelect.value;
    let pattern = rulePatternInput.value.trim();
    if (!pattern) {
      showError("値を入力してください。");
      return;
    }

    if (type === "handle") {
      pattern = pattern.replace(/^@+/, "");
      if (!/^[A-Za-z0-9_]{1,30}$/.test(pattern)) {
        showError("有効なユーザーID（英数字と_）を入力してください。");
        return;
      }
    } else if (type === "name_regex") {
      try {
        new RegExp(pattern);
      } catch {
        showError("正規表現の構文が正しくありません。");
        return;
      }
    }

    settings.rules.push({
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      pattern,
      enabled: true,
    });
    rulePatternInput.value = "";
    saveSettings(settings);
  });

  resetBtn.addEventListener("click", () => {
    showError("");
    saveSettings(structuredClone(DEFAULT_SETTINGS));
  });

  // 現在開いているタブがプロフィールページなら @ID を入力欄に自動補完
  if (chrome.tabs && chrome.tabs.query) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const urlStr = tabs?.[0]?.url;
      if (!urlStr) return;
      try {
        const url = new URL(urlStr);
        if (url.hostname === "x.com" || url.hostname === "twitter.com") {
          const seg = url.pathname.split("/").filter(Boolean)[0];
          if (seg && /^[A-Za-z0-9_]{1,30}$/.test(seg) && !RESERVED_PATHS.has(seg.toLowerCase())) {
            ruleTypeSelect.value = "handle";
            rulePatternInput.value = seg;
          }
        }
      } catch {
        // 無視
      }
    });
  }

  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    settings = {
      enabled: items.enabled !== false,
      rules: Array.isArray(items.rules) ? items.rules : structuredClone(DEFAULT_SETTINGS.rules),
    };
    render();
  });
})();
