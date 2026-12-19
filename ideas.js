(() => {
  "use strict";
  const api = window.KotodamaIdeas;
  const get = id => document.getElementById(id);
  const form = get("ideaForm");
  const nickname = get("ideaNickname");
  const message = get("ideaMessage");
  const review = get("ideaReview");
  const success = get("ideaSuccess");
  const sendButton = get("sendIdeaButton");
  const editButton = get("editIdeaButton");
  const notice = get("ideaPageNotice");
  const editId = new URLSearchParams(location.search).get("edit");
  const editRecord = editId ? api.ownRecord(editId) : null;
  let sending = false;
  let reviewed = null;

  function setNotice(text) {
    notice.hidden = !text;
    notice.textContent = text || "";
  }

  function counts() {
    get("nicknameCount").textContent = nickname.value.length + " / " + nickname.maxLength;
    get("messageCount").textContent = message.value.length + " / " + message.maxLength;
    get("ideaFormError").hidden = true;
  }

  function formError(text, field) {
    get("ideaFormError").textContent = text;
    get("ideaFormError").hidden = false;
    field.focus();
  }

  function sendError(text) {
    get("ideaSendError").textContent = text;
    get("ideaSendError").hidden = !text;
  }

  function renderHistory() {
    const history = get("ownIdeasList");
    const posts = api.ownPosts();
    if (!posts.length) {
      const p = document.createElement("p");
      p.className = "ideas-intro";
      p.textContent = "このブラウザの投稿はまだありません。";
      history.replaceChildren(p);
      return;
    }
    history.classList.add("idea-chat__list");
    history.setAttribute("role", "list");
    history.replaceChildren(...posts.map(post => api.makePost(post)));
  }

  function initialize() {
    renderHistory();
    try { api.checkStorage(); }
    catch (_) {
      setNotice("投稿にはブラウザの保存機能が必要です。保存を許可して再読み込みしてください。");
      form.hidden = true;
      return;
    }
    if (editId && !editRecord) {
      setNotice("このブラウザからは、この投稿を修正できません。");
      form.hidden = true;
      return;
    }
    if (editRecord) {
      get("ideaFormTitle").textContent = "アイデアの修正";
      get("ideaFormIntro").textContent = "元の投稿を上書きします。新規投稿回数には含まれません。";
      nickname.value = editRecord.post.nickname;
      message.value = editRecord.post.message;
      sendButton.textContent = "修正を保存する";
    } else {
      const today = api.ownPosts().find(post => api.day(post.created_at) === api.day());
      if (today) {
        setNotice("本日は投稿済みです。下の「自分の投稿」から修正できます。次の新規投稿は日本時間の明日0時からです。");
        form.hidden = true;
        return;
      }
    }
    counts();
    get("reviewButton").disabled = false;
  }

  function reviewIdea(event) {
    event.preventDefault();
    const name = nickname.value.trim();
    const text = message.value.trim();
    if (!name || name.length > 20 || /[\u0000-\u001f\u007f]/.test(name)) {
      formError("ニックネームを1〜20文字で入力してください。", nickname);
      return;
    }
    if (!text || text.length > 300 || /[\u0000-\u0008\u000b-\u000c\u000e-\u001f\u007f]/.test(text)) {
      formError("アイデアを1〜300文字で入力してください。", message);
      return;
    }
    reviewed = { nickname: name, message: text };
    get("reviewNickname").textContent = name;
    get("reviewMessage").textContent = text;
    sendError("");
    get("ideaSendStatus").textContent = "内容を確認して保存してください。";
    form.hidden = true;
    review.hidden = false;
    get("reviewTitle").focus();
  }

  function backToInput() {
    if (sending) return;
    review.hidden = true;
    form.hidden = false;
    nickname.focus();
  }

  async function send() {
    if (sending || !reviewed) return;
    sending = true;
    sendButton.disabled = true;
    editButton.disabled = true;
    sendError("");
    get("ideaSendStatus").textContent = "保存しています…";
    try {
      const result = await api.submit(reviewed.nickname, reviewed.message, editId);
      if (!result.ok) {
        sendError(result.message || "保存できませんでした。");
        get("ideaSendStatus").textContent = "内容は保持されています。";
        return;
      }
      review.hidden = true;
      success.hidden = false;
      get("ideaSuccessTitle").textContent = editId ? "修正を保存しました！" : "投稿が完了しました！";
      get("ideaSuccessMessage").textContent = result.duplicate
        ? "すでに保存済みの投稿を確認できました。ホーム画面または自分の投稿から内容を確認できます。"
        : "アイデアを保存しました。ホーム画面のチャット欄から確認できます。";
      get("ideaSuccessEdit").href = "ideas.html?edit=" + encodeURIComponent(result.post.id);
      renderHistory();
      get("ideaSuccessTitle").focus();
    } catch (_) {
      sendError("通信または保存結果の確認ができませんでした。すでに保存されている可能性もあります。同じ内容で再試行するか、ホーム画面をご確認ください。");
      get("ideaSendStatus").textContent = "入力内容は保持されています。";
    } finally {
      sending = false;
      sendButton.disabled = false;
      editButton.disabled = false;
    }
  }

  nickname.addEventListener("input", counts);
  message.addEventListener("input", counts);
  form.addEventListener("submit", reviewIdea);
  editButton.addEventListener("click", backToInput);
  sendButton.addEventListener("click", send);
  initialize();
})();
