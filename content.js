(() => {
  "use strict";

  const HIDDEN_ATTR = "data-x-hide-pause";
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

  let currentSettings = structuredClone(DEFAULT_SETTINGS);
  let compiledRules = [];

  /**
   * ルールを事前コンパイルする
   */
  function compileRules(settings) {
    if (!settings.enabled) {
      compiledRules = [];
      return;
    }
    const result = [];
    for (const rule of settings.rules || []) {
      if (!rule.enabled || !rule.pattern) continue;
      if (rule.type === "handle") {
        const normalized = rule.pattern.trim().replace(/^@+/, "").toLowerCase();
        if (normalized) {
          result.push({ type: "handle", handle: normalized });
        }
      } else if (rule.type === "name_text") {
        result.push({ type: "name_text", text: rule.pattern.toLowerCase() });
      } else if (rule.type === "name_regex") {
        try {
          result.push({
            type: "name_regex",
            regex: new RegExp(rule.pattern),
          });
        } catch {
          // 無効な正規表現はスキップ
        }
      }
    }
    compiledRules = result;
  }

  /**
   * 要素内のテキストおよび Twemoji の <img alt="..."> を連結して取得する
   */
  function getRenderedText(el) {
    if (!el) return "";
    let out = "";
    const walker = document.createTreeWalker(
      el,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      {
        acceptNode(node) {
          if (node.nodeType === Node.TEXT_NODE) {
            return NodeFilter.FILTER_ACCEPT;
          }
          if (node.nodeType === Node.ELEMENT_NODE && node.tagName === "IMG") {
            return NodeFilter.FILTER_ACCEPT;
          }
          return NodeFilter.FILTER_SKIP;
        },
      }
    );
    let current;
    while ((current = walker.nextNode())) {
      if (current.nodeType === Node.TEXT_NODE) {
        out += current.nodeValue || "";
      } else if (current.tagName === "IMG") {
        out += current.getAttribute("alt") || "";
      }
    }
    return out;
  }

  /**
   * 要素から @username（小文字、@なし）を抽出する
   */
  function extractHandle(el) {
    if (!el) return "";
    const spans = el.querySelectorAll("span");
    for (const span of spans) {
      const text = (span.textContent || "").trim();
      const match = text.match(/^@([A-Za-z0-9_]{1,30})$/);
      if (match) {
        return match[1].toLowerCase();
      }
    }
    const anchor = el.matches('a[href^="/"]') ? el : el.querySelector('a[href^="/"]');
    if (anchor) {
      const href = anchor.getAttribute("href") || "";
      const match = href.match(/^\/([A-Za-z0-9_]{1,30})(?:$|[/?#])/);
      if (match) {
        return match[1].toLowerCase();
      }
    }
    return "";
  }

  /**
   * 表示名と@IDがコンパイル済みルールのいずれかに一致するか判定する
   */
  function matchesAnyRule(nameEl, handleEl) {
    if (compiledRules.length === 0) return false;
    const displayName = nameEl ? getRenderedText(nameEl) : "";
    const displayNameLower = displayName.toLowerCase();
    const handle = handleEl ? extractHandle(handleEl) : "";

    for (const rule of compiledRules) {
      if (rule.type === "handle" && handle && handle === rule.handle) {
        return true;
      }
      if (rule.type === "name_text" && displayNameLower.includes(rule.text)) {
        return true;
      }
      if (rule.type === "name_regex" && displayName && rule.regex.test(displayName)) {
        return true;
      }
    }
    return false;
  }

  /**
   * 要素を非表示にする（仮想スクロールによるDOM再利用に備えてフラグを付ける）
   */
  function setHidden(target, shouldHide) {
    if (!target) return;
    if (shouldHide) {
      if (target.getAttribute(HIDDEN_ATTR) !== "1") {
        target.setAttribute(HIDDEN_ATTR, "1");
        target.style.setProperty("display", "none", "important");
      }
    } else if (target.getAttribute(HIDDEN_ATTR) === "1") {
      target.removeAttribute(HIDDEN_ATTR);
      target.style.removeProperty("display");
    }
  }

  /**
   * タイムラインのツイート・リポスト・ユーザー一覧などを走査して非表示にする
   */
  function scanAndHide() {
    // 1. ツイート（投稿・返信・リポスト）
    const tweets = document.querySelectorAll('article[data-testid="tweet"]');
    for (const tweet of tweets) {
      const container = tweet.closest('[data-testid="cellInnerDiv"]') || tweet;
      const authorBlock = tweet.querySelector('[data-testid="User-Name"]');
      const socialContext = tweet.querySelector('[data-testid="socialContext"]');
      const socialLink = socialContext
        ? socialContext.closest('a[href^="/"]') || socialContext
        : null;

      const shouldHide =
        matchesAnyRule(authorBlock, authorBlock) ||
        matchesAnyRule(socialContext, socialLink);
      setHidden(container, shouldHide);
    }

    // 2. ユーザー一覧（おすすめユーザー、検索結果のアカウント、フォロワー一覧など）
    const userCells = document.querySelectorAll('[data-testid="UserCell"]');
    for (const cell of userCells) {
      const container = cell.closest('[data-testid="cellInnerDiv"]') || cell;
      const nameLink =
        cell.querySelector('a[role="link"] [dir="ltr"]') ||
        cell.querySelector('[dir="ltr"]');
      setHidden(container, matchesAnyRule(nameLink, cell));
    }

    // 3. 検索ボックスのオートコンプリート候補
    const typeaheadUsers = document.querySelectorAll('[data-testid="TypeaheadUser"]');
    for (const item of typeaheadUsers) {
      const container = item.closest('[role="option"]') || item;
      setHidden(container, matchesAnyRule(item, item));
    }
  }

  let scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      scanAndHide();
    });
  }

  function applySettings(settings) {
    currentSettings = {
      enabled: settings.enabled !== false,
      rules: Array.isArray(settings.rules) ? settings.rules : DEFAULT_SETTINGS.rules,
    };
    compileRules(currentSettings);
    scanAndHide();
  }

  // 初回設定読み込み & 変更監視
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    applySettings(items);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    const updated = { ...currentSettings };
    if (changes.enabled) updated.enabled = changes.enabled.newValue;
    if (changes.rules) updated.rules = changes.rules.newValue;
    applySettings(updated);
  });

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
})();
