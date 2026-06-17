const STORAGE_KEY = "inspirationRecords";

const pageTitleElement = document.querySelector("#pageTitle");
const pageUrlElement = document.querySelector("#pageUrl");
const selectedTextElement = document.querySelector("#selectedText");
const noteInput = document.querySelector("#noteInput");
const tagsInput = document.querySelector("#tagsInput");
const saveButton = document.querySelector("#saveButton");
const exportButton = document.querySelector("#exportButton");
const clearButton = document.querySelector("#clearButton");
const statusMessage = document.querySelector("#statusMessage");
const recordsList = document.querySelector("#recordsList");

let currentPage = {
  title: "",
  url: "",
  selectedText: ""
};

document.addEventListener("DOMContentLoaded", async () => {
  await loadCurrentPage();
  await renderRecentRecords();

  saveButton.addEventListener("click", saveCurrentInspiration);
  exportButton.addEventListener("click", exportAllRecords);
  clearButton.addEventListener("click", clearAllRecords);
});

async function loadCurrentPage() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    currentPage.title = tab?.title || "未命名页面";
    currentPage.url = tab?.url || "";

    pageTitleElement.textContent = currentPage.title;
    pageTitleElement.classList.remove("loading");
    pageUrlElement.textContent = currentPage.url || "无法读取当前链接";
    pageUrlElement.href = currentPage.url || "#";

    currentPage.selectedText = await getSelectedTextFromTab(tab?.id);
    renderSelectedText(currentPage.selectedText);
  } catch (error) {
    showStatus("读取当前页面失败，请刷新页面后再试。", "error");
    pageTitleElement.textContent = "读取失败";
    pageUrlElement.textContent = "读取失败";
    renderSelectedText("");
  }
}

async function getSelectedTextFromTab(tabId) {
  if (!tabId) return "";

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"]
    });

    const response = await chrome.tabs.sendMessage(tabId, {
      type: "GET_SELECTED_TEXT"
    });

    return response?.selectedText || "";
  } catch (error) {
    return "";
  }
}

function renderSelectedText(text) {
  if (!text) {
    selectedTextElement.textContent = "你还没有选中文字，也可以只保存页面和备注。";
    selectedTextElement.classList.add("muted");
    return;
  }

  selectedTextElement.textContent = text;
  selectedTextElement.classList.remove("muted");
}

async function saveCurrentInspiration() {
  const record = {
    id: createId(),
    title: currentPage.title || "未命名页面",
    url: currentPage.url || "",
    selectedText: currentPage.selectedText || "",
    note: noteInput.value.trim(),
    tags: parseTags(tagsInput.value),
    createdAt: new Date().toISOString()
  };

  try {
    const records = await getAllRecords();
    records.unshift(record);
    await setAllRecords(records);

    noteInput.value = "";
    tagsInput.value = "";
    showStatus("已保存", "success");
    await renderRecentRecords();
  } catch (error) {
    showStatus("保存失败，请稍后再试。", "error");
  }
}

async function renderRecentRecords() {
  try {
    const records = await getAllRecords();
    const recentRecords = records.slice(0, 10);

    recordsList.innerHTML = "";

    if (recentRecords.length === 0) {
      recordsList.innerHTML = '<p class="empty">还没有保存过灵感。</p>';
      return;
    }

    const fragment = document.createDocumentFragment();

    recentRecords.forEach((record) => {
      fragment.appendChild(createRecordElement(record));
    });

    recordsList.appendChild(fragment);
  } catch (error) {
    recordsList.innerHTML = '<p class="empty">读取记录失败，请重新打开插件。</p>';
  }
}

function createRecordElement(record) {
  const item = document.createElement("article");
  item.className = "record";

  const head = document.createElement("div");
  head.className = "record-head";

  const title = document.createElement("h3");
  title.className = "record-title";
  title.title = record.title || "未命名页面";
  title.textContent = record.title || "未命名页面";

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.textContent = "删除";
  deleteButton.addEventListener("click", () => deleteRecord(record.id));

  head.append(title, deleteButton);

  const excerpt = document.createElement("p");
  excerpt.className = "record-excerpt";
  excerpt.textContent = record.selectedText || record.note || "未保存选中文字或备注";

  const meta = document.createElement("div");
  meta.className = "record-meta";

  const time = document.createElement("span");
  time.className = "time";
  time.textContent = formatDate(record.createdAt);
  meta.appendChild(time);

  (record.tags || []).slice(0, 4).forEach((tagText) => {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = tagText;
    meta.appendChild(tag);
  });

  const link = document.createElement("a");
  link.className = "record-link";
  link.href = record.url || "#";
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = record.url || "无原网页链接";

  item.append(head, excerpt, meta, link);
  return item;
}

async function deleteRecord(recordId) {
  try {
    const records = await getAllRecords();
    const nextRecords = records.filter((record) => record.id !== recordId);
    await setAllRecords(nextRecords);
    showStatus("已删除", "success");
    await renderRecentRecords();
  } catch (error) {
    showStatus("删除失败，请稍后再试。", "error");
  }
}

async function clearAllRecords() {
  const confirmed = confirm("确定要清空全部灵感吗？这个操作不能撤销。");
  if (!confirmed) return;

  try {
    await setAllRecords([]);
    showStatus("已清空全部灵感", "success");
    await renderRecentRecords();
  } catch (error) {
    showStatus("清空失败，请稍后再试。", "error");
  }
}

async function exportAllRecords() {
  try {
    const records = await getAllRecords();
    const exportData = {
      app: "灵感捕手",
      exportedAt: new Date().toISOString(),
      total: records.length,
      records
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `inspiration-catcher-export-${getDateStamp()}.json`;
    link.click();

    URL.revokeObjectURL(url);
    showStatus("已导出 JSON 文件", "success");
  } catch (error) {
    showStatus("导出失败，请稍后再试。", "error");
  }
}

async function getAllRecords() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : [];
}

async function setAllRecords(records) {
  await chrome.storage.local.set({ [STORAGE_KEY]: records });
}

function parseTags(input) {
  return input
    .split(/[,，]/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function createId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatDate(value) {
  if (!value) return "";

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function getDateStamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function showStatus(message, type = "") {
  statusMessage.textContent = message;
  statusMessage.className = `status ${type}`.trim();
}
