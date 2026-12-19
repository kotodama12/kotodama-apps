(() => {
  "use strict";
  const api = window.KotodamaIdeas;
  const list = document.getElementById("ideaChatList");
  const status = document.getElementById("ideaChatStatus");
  const count = document.getElementById("ideaChatCount");
  const refresh = document.getElementById("ideaChatRefresh");
  let loading = false;
  let loaded = false;
  let previous = "";

  function showState(text) {
    const p = document.createElement("p");
    p.className = "idea-chat__state";
    p.setAttribute("role", "status");
    p.textContent = text;
    list.replaceChildren(p);
  }

  async function update() {
    if (loading) return;
    loading = true;
    refresh.disabled = true;
    try {
      const posts = await api.list();
      const signature = JSON.stringify(posts);
      if (!loaded || signature !== previous) {
        const scroll = list.scrollTop;
        if (posts.length) {
          list.replaceChildren(...posts.map(post => api.makePost(post)));
          list.scrollTop = scroll;
        } else {
          showState("まだアイデアがありません。最初のアイデアを投稿してみませんか？");
        }
        previous = signature;
      }
      loaded = true;
      count.textContent = posts.length + "件";
      status.textContent = "新規投稿は1日1回です。";
    } catch (_) {
      if (!loaded) showState("投稿一覧を取得できませんでした。");
      status.textContent = "接続できません。少し待って再度更新してください。";
    } finally {
      loading = false;
      refresh.disabled = false;
    }
  }

  refresh.addEventListener("click", update);
  window.addEventListener("pageshow", event => {
    if (event.persisted) { previous = ""; update(); }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) update();
  });
  update();
  setInterval(() => {
    if (!document.hidden) update();
  }, 60000);
})();
