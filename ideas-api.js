// Kotodama Apps — 公開用GAS APIと、このブラウザの投稿管理。
// このURLは公開用の受付窓口。編集トークンやGoogleの認証情報は含まない。
(() => {
  "use strict";
  const ENDPOINT = "https://script.google.com/macros/s/AKfycbxRoSBdsBtO1X4c5xxOJ8jKUykvf-m_EsIhjnYSPREzkRlwb1SeFRn4xcVYsvI7Q9ZFCw/exec";
  const PREFIX = "kotodama-ideas-v1:";
  const isSecret = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  const isId = value => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
  const validPost = p => p && isId(p.id) && typeof p.nickname === "string" &&
    typeof p.message === "string" && typeof p.created_at === "string" &&
    Number.isFinite(Date.parse(p.created_at)) && typeof p.updated_at === "string" &&
    Number.isFinite(Date.parse(p.updated_at));

  function randomSecret() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)),
      value => value.toString(16).padStart(2, "0")).join("");
  }

  function read(key) {
    const value = localStorage.getItem(PREFIX + key);
    return value === null ? null : JSON.parse(value);
  }

  function write(key, value) {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  }

  function checkStorage() {
    const key = PREFIX + "check";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
  }

  function userId() {
    let id = read("user");
    if (!isSecret(id)) {
      id = randomSecret();
      write("user", id);
    }
    return id;
  }

  function day(value = new Date()) {
    const fields = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date(value));
    const part = name => fields.find(x => x.type === name).value;
    return [part("year"), part("month"), part("day")].join("-");
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat("ja-JP", {
      timeZone: "Asia/Tokyo", year: "numeric", month: "numeric",
      day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false
    }).format(new Date(value));
  }

  function ownRecord(id) {
    if (!isId(id)) return null;
    try {
      const record = read("post:" + id);
      return record && isSecret(record.token) && validPost(record.post) && record.post.id === id ? record : null;
    } catch (_) {
      return null;
    }
  }

  function ownPosts() {
    try {
      const records = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(PREFIX + "post:")) continue;
        const record = ownRecord(key.slice((PREFIX + "post:").length));
        if (record) records.push(record.post);
      }
      return records.sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (_) {
      return [];
    }
  }

  function rememberPost(post, token) {
    if (!validPost(post) || !isSecret(token)) throw new Error("投稿情報を確認できません。");
    write("post:" + post.id, { post, token });
  }

  function pendingToken() {
    const key = "pending:" + day();
    let token = read(key);
    if (!isSecret(token)) {
      token = randomSecret();
      write(key, token);
    }
    return token;
  }

  async function request(data) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const options = {
        method: data ? "POST" : "GET",
        credentials: "omit",
        redirect: "follow",
        signal: controller.signal
      };
      // 単純リクエストとして送信。no-corsを使って成功を推測しない。
      if (data) {
        options.headers = { "Content-Type": "text/plain;charset=UTF-8" };
        options.body = JSON.stringify(data);
      }
      const response = await fetch(ENDPOINT, options);
      if (!response.ok) throw new Error("HTTP " + response.status);
      const result = await response.json();
      if (!result || typeof result.ok !== "boolean") throw new Error("Invalid response");
      return result;
    } finally {
      clearTimeout(timer);
    }
  }

  async function list() {
    const result = await request();
    if (!result.ok || !Array.isArray(result.posts)) {
      throw new Error(result.message || "投稿一覧を取得できません。");
    }
    return result.posts.filter(validPost);
  }

  async function submit(nickname, message, editId) {
    checkStorage();
    const id = userId();
    const record = editId ? ownRecord(editId) : null;
    if (editId && !record) return { ok: false, message: "このブラウザには編集権限がありません。" };
    const token = record ? record.token : pendingToken();
    const data = { action: record ? "edit" : "create", nickname, message, user_id: id, edit_token: token };
    if (record) data.id = editId;
    const result = await request(data);
    if (result.ok) {
      if (!validPost(result.post)) throw new Error("保存結果を確認できません。");
      rememberPost(result.post, token);
    }
    return result;
  }

  function makePost(post, allowEdit = true) {
    const article = document.createElement("article");
    article.className = "idea-chat__post";
    article.setAttribute("role", "listitem");
    const meta = document.createElement("div");
    meta.className = "idea-chat__meta";
    const nickname = document.createElement("span");
    nickname.className = "idea-chat__nickname";
    nickname.textContent = post.nickname;
    const time = document.createElement("time");
    time.dateTime = post.created_at;
    time.textContent = formatDate(post.created_at);
    meta.append(nickname, time);
    const message = document.createElement("p");
    message.className = "idea-chat__message";
    message.textContent = post.message;
    article.append(meta, message);
    const edited = Date.parse(post.updated_at) > Date.parse(post.created_at);
    const owned = allowEdit && ownRecord(post.id);
    if (edited || owned) {
      const footer = document.createElement("div");
      footer.className = "idea-chat__post-footer";
      const label = document.createElement("span");
      label.textContent = edited ? "編集済み" : "";
      footer.append(label);
      if (owned) {
        // URLに載せるのは公開IDのみ。秘密トークンはブラウザから外に出さない。
        const link = document.createElement("a");
        link.className = "idea-chat__edit-link";
        link.href = "ideas.html?edit=" + encodeURIComponent(post.id);
        link.textContent = "修正する";
        footer.append(link);
      }
      article.append(footer);
    }
    return article;
  }

  window.KotodamaIdeas = Object.freeze({
    list, submit, checkStorage, ownRecord, ownPosts, day, makePost
  });
})();
