(() => {
  "use strict";

  // ⏸ (U+23F8) および ⏸️ (U+23F8 U+FE0F) にマッチ
  const PAUSE_REGEX = /\u23F8\uFE0F?/;
  const HIDDEN_ATTR = "data-x-hide-pause";

  /**
   * 要素内のテキストまたは Twemoji の <img alt="..."> に ⏸️ が含まれるか判定する
   */
  function hasPauseEmoji(el) {
    if (!el) return false;
    if (PAUSE_REGEX.test(el.textContent || "")) {
      return true;
    }
    const imgs = el.querySelectorAll("img[alt]");
    for (const img of imgs) {
      if (PAUSE_REGEX.test(img.getAttribute("alt") || "")) {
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
      // 投稿者名（先頭の User-Name）とリポスト者表示（socialContext）を確認
      const authorName = tweet.querySelector('[data-testid="User-Name"]');
      const socialContext = tweet.querySelector('[data-testid="socialContext"]');
      const shouldHide = hasPauseEmoji(authorName) || hasPauseEmoji(socialContext);
      setHidden(container, shouldHide);
    }

    // 2. ユーザー一覧（おすすめユーザー、検索結果のアカウント、フォロワー一覧など）
    const userCells = document.querySelectorAll('[data-testid="UserCell"]');
    for (const cell of userCells) {
      const container = cell.closest('[data-testid="cellInnerDiv"]') || cell;
      // UserCell 内のプロフィールリンクや表示名部分を確認（自己紹介文の誤爆を防ぐため最初のリンクブロック優先）
      const nameLink =
        cell.querySelector('a[role="link"] [dir="ltr"]') ||
        cell.querySelector('[dir="ltr"]');
      setHidden(container, hasPauseEmoji(nameLink));
    }

    // 3. 検索ボックスのオートコンプリート候補
    const typeaheadUsers = document.querySelectorAll('[data-testid="TypeaheadUser"]');
    for (const item of typeaheadUsers) {
      const container = item.closest('[role="option"]') || item;
      setHidden(container, hasPauseEmoji(item));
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

  // 初回実行とDOM変更の監視
  scanAndHide();
  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
})();
