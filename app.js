const STORAGE_KEY = "voice_task_manager.tasks";

/** @typedef {{id: string, title: string, stage: 'todo' | 'in_progress' | 'done'}} Task */

const stages = {
  todo: document.querySelector("#todo-list"),
  in_progress: document.querySelector("#in_progress-list"),
  done: document.querySelector("#done-list"),
};

const form = document.querySelector("#task-form");
const input = document.querySelector("#task-input");
const template = document.querySelector("#task-item-template");
const voiceBtn = document.querySelector("#voice-btn");
const voiceStatus = document.querySelector("#voice-status");

/** @type {Task[]} */
let tasks = loadTasks();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  addTask(input.value.trim());
  input.value = "";
});

function addTask(title) {
  if (!title) return;
  const task = {
    id: crypto.randomUUID(),
    title,
    stage: "todo",
  };
  tasks.push(task);
  persistAndRender();
  speak(`Задача ${title} добавлена.`);
}

function deleteTask(id) {
  const found = tasks.find((task) => task.id === id);
  tasks = tasks.filter((task) => task.id !== id);
  persistAndRender();
  if (found) speak(`Задача ${found.title} удалена.`);
}

function setStage(id, stage) {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;
  task.stage = stage;
  persistAndRender();
}

function persistAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  render();
}

function loadTasks() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function render() {
  Object.values(stages).forEach((list) => {
    list.innerHTML = "";
  });

  for (const task of tasks) {
    const fragment = template.content.cloneNode(true);
    const item = fragment.querySelector(".task-item");
    const titleEl = fragment.querySelector(".task-title");
    const deleteBtn = fragment.querySelector(".delete-btn");
    const select = fragment.querySelector(".stage-select");

    item.dataset.id = task.id;
    titleEl.textContent = task.title;
    select.value = task.stage;

    deleteBtn.addEventListener("click", () => deleteTask(task.id));
    select.addEventListener("change", (event) => {
      setStage(task.id, event.target.value);
    });

    stages[task.stage].appendChild(fragment);
  }
}

function normalizeText(text) {
  return text.toLowerCase().replace(/[.!?,]/g, "").trim();
}

function findTaskByTitlePart(raw) {
  const clean = normalizeText(raw);
  return tasks.find((task) => normalizeText(task.title).includes(clean));
}

function parseStage(raw) {
  const text = normalizeText(raw);
  if (text.includes("работ")) return "in_progress";
  if (text.includes("готов") || text.includes("заверш") || text.includes("done")) return "done";
  if (text.includes("нужно") || text.includes("сделать") || text.includes("todo")) return "todo";
  return null;
}

function processVoiceCommand(rawCommand) {
  const command = normalizeText(rawCommand);

  if (command.startsWith("создай задачу") || command.startsWith("добавь задачу")) {
    const title = command.replace("создай задачу", "").replace("добавь задачу", "").trim();
    if (title) {
      addTask(title);
      return;
    }
  }

  if (command.startsWith("заверши задачу")) {
    const title = command.replace("заверши задачу", "").trim();
    const task = findTaskByTitlePart(title);
    if (task) {
      setStage(task.id, "done");
      speak(`Задача ${task.title} отмечена как готово.`);
      return;
    }
  }

  if (command.startsWith("удали задачу")) {
    const title = command.replace("удали задачу", "").trim();
    const task = findTaskByTitlePart(title);
    if (task) {
      deleteTask(task.id);
      return;
    }
  }

  if (command.startsWith("перемести")) {
    const [, rest] = command.split("перемести");
    const [taskName, stageName] = rest.split(" в ");
    if (taskName && stageName) {
      const task = findTaskByTitlePart(taskName.trim());
      const stage = parseStage(stageName.trim());
      if (task && stage) {
        setStage(task.id, stage);
        speak(`Переместила задачу ${task.title}.`);
        return;
      }
    }
  }

  speak("Не удалось распознать команду. Повторите иначе.");
}

function speak(message) {
  if (!("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(message);
  utterance.lang = "ru-RU";
  window.speechSynthesis.speak(utterance);
}

function setupVoiceControl() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    voiceBtn.disabled = true;
    voiceStatus.textContent = "Ваш браузер не поддерживает распознавание речи.";
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "ru-RU";
  recognition.interimResults = false;
  recognition.continuous = false;

  let isListening = false;

  voiceBtn.addEventListener("click", () => {
    if (isListening) {
      recognition.stop();
      return;
    }
    recognition.start();
  });

  recognition.onstart = () => {
    isListening = true;
    voiceBtn.textContent = "🛑 Остановить";
    voiceStatus.textContent = "Слушаю...";
  };

  recognition.onend = () => {
    isListening = false;
    voiceBtn.textContent = "🎤 Начать слушать";
    voiceStatus.textContent = "Голосовое управление выключено.";
  };

  recognition.onerror = (event) => {
    voiceStatus.textContent = `Ошибка распознавания: ${event.error}`;
  };

  recognition.onresult = (event) => {
    const text = event.results[0][0].transcript;
    voiceStatus.textContent = `Распознано: «${text}»`;
    processVoiceCommand(text);
  };
}

render();
setupVoiceControl();
