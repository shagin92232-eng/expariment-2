import * as pdfjsLib from
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.min.mjs";

const DEBUG_COORDS = false;
const PDF_SCALE = 1.5;
const ISSUE_OVERLAY = {
  date: {
    box: {
      x: 28.6,
      y: 218.98,
      width: 200.37,
      height: 22.57,
      bgColor: "#ffffff"
    },
    segments: [
      { text: "ইস্যুর তারিখ", va: -35 },
      { text: "\t: DD/MM/YYYY", va: 0, value: "date" }
    ]
  },
  time: {
    box: {
      x: 30.3,
      y: 244.07,
      width: 172.34,
      height: 22.57,
      bgColor: "#ffffff"
    },
    segments: [
      { text: "ইস্যুর ", va: -35 },
      { text: "সময়", va: -100 },
      { text: "\t\t: HH:MM:SS", va: 10, value: "time" }
    ]
  }
};

document.addEventListener("contextmenu", event => event.preventDefault());
document.addEventListener("dragstart", event => event.preventDefault());

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.worker.min.mjs";

const pagesElement = document.getElementById("pages");
const errorElement = document.getElementById("error");
const pageCanvases = [];
let renderTasks = [];
let renderGeneration = 0;
let resizeTimer;

if (DEBUG_COORDS) {
  document.documentElement.classList.add("debug-coords");
}

function localDateTime() {
  const now = new Date();
  const pad = value => String(value).padStart(2, "0");
  return {
    date: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${
      String(now.getFullYear()).padStart(4, "0")
    }`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  };
}

function addRow(overlay, key, value) {
  const rowConfig = ISSUE_OVERLAY[key];
  const box = document.createElement("div");
  box.className = "overlay-box";
  Object.assign(box.style, {
    left: `${rowConfig.box.x}px`,
    top: `${rowConfig.box.y}px`,
    width: `${rowConfig.box.width}px`,
    height: `${rowConfig.box.height}px`,
    backgroundColor: rowConfig.box.bgColor
  });
  overlay.appendChild(box);

  const row = document.createElement("div");
  row.className = "overlay-row";
  row.style.left = `${rowConfig.box.x}px`;
  row.style.top = `${rowConfig.box.y}px`;
  const segments = [];

  for (const config of rowConfig.segments) {
    const segment = document.createElement("span");
    segment.className = "overlay-segment";
    segment.style.top = `${config.va}px`;
    segment.textContent = config.value
      ? config.text.replace(
        config.value === "date" ? "DD/MM/YYYY" : "HH:MM:SS",
        value[config.value]
      )
      : config.text;
    row.appendChild(segment);
    segments.push(segment);
  }

  overlay.appendChild(row);
  return segments;
}

function colonBounds(segment) {
  const textNode = segment.firstChild;
  const colonIndex = textNode.textContent.indexOf(":");
  const range = document.createRange();
  range.setStart(textNode, colonIndex);
  range.setEnd(textNode, colonIndex + 1);
  return range.getBoundingClientRect();
}

function createIssueOverlay(pageWrapper, viewport) {
  const overlay = document.createElement("div");
  overlay.className = "overlay-coordinate-space";
  overlay.style.width = `${viewport.width}px`;
  overlay.style.height = `${viewport.height}px`;

  const dateTime = localDateTime();
  const dateSegments = addRow(overlay, "date", dateTime);
  const timeSegments = addRow(overlay, "time", dateTime);
  pageWrapper.appendChild(overlay);

  function alignColons() {
    timeSegments[2].style.left = "0px";
    const dateColon = colonBounds(dateSegments[1]);
    const timeColon = colonBounds(timeSegments[2]);
    const delta = dateColon.left - timeColon.left;
    timeSegments[2].style.left = `${delta}px`;
  }

  document.fonts.ready.then(alignColons);
  alignColons();
  return overlay;
}

function updateOverlayScale({ wrapper, overlay, viewport }) {
  if (!overlay) return;
  const scale = wrapper.clientWidth / viewport.width;
  overlay.style.transform = `scale(${scale})`;
}

async function renderPages() {
  const generation = ++renderGeneration;

  for (const task of renderTasks) {
    task.cancel();
  }
  renderTasks = [];

  const pixelRatio = window.devicePixelRatio || 1;

  for (const pageData of pageCanvases) {
    if (generation !== renderGeneration) return;

    const { page, canvas, viewport, wrapper, overlay } = pageData;
    canvas.width = Math.ceil(viewport.width * pixelRatio);
    canvas.height = Math.ceil(viewport.height * pixelRatio);

    const task = page.render({
      canvasContext: canvas.getContext("2d"),
      viewport,
      transform: [pixelRatio, 0, 0, pixelRatio, 0, 0]
    });

    renderTasks.push(task);

    try {
      await task.promise;
    } catch (error) {
      if (error.name !== "RenderingCancelledException") {
        throw error;
      }
    }

    updateOverlayScale({ wrapper, overlay, viewport });
  }
}

function scheduleRender() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    renderPages().catch(() => {
      errorElement.hidden = false;
    });
  }, 120);
}

try {
  const pdf = await pdfjsLib.getDocument("./exparement.pdf").promise;

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: PDF_SCALE });
    const canvas = document.createElement("canvas");
    const wrapper = document.createElement("div");
    wrapper.className = "pdf-page";
    wrapper.style.setProperty("--page-width", `${viewport.width}px`);
    wrapper.appendChild(canvas);
    pagesElement.appendChild(wrapper);

    const overlay = pageNumber === 1
      ? createIssueOverlay(wrapper, viewport)
      : null;

    pageCanvases.push({ page, canvas, viewport, wrapper, overlay });
  }

  await renderPages();
  window.addEventListener("resize", scheduleRender);
} catch {
  errorElement.hidden = false;
}
