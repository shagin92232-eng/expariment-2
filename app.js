import * as pdfjsLib from
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.2.67/build/pdf.min.mjs";

const DEBUG_COORDS = false;
const PDF_SCALE = 1.5;
const OVERLAY_CONFIG = {
  x: 28.6,
  y: 218.98,
  colonOffsetX: 136,
  fontSizePx: 22.67,
  rowGapPx: 2.52,
  maskWidth: 265,
  maskHeight: 22.57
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

function createIssueOverlay(pageWrapper, viewport) {
  const coordinateSpace = document.createElement("div");
  coordinateSpace.className = "overlay-coordinate-space";
  coordinateSpace.style.width = `${viewport.width}px`;
  coordinateSpace.style.height = `${viewport.height}px`;

  const overlay = document.createElement("div");
  overlay.className = "issue-overlay";
  overlay.style.setProperty("--overlay-x", `${OVERLAY_CONFIG.x}px`);
  overlay.style.setProperty("--overlay-y", `${OVERLAY_CONFIG.y}px`);
  overlay.style.setProperty(
    "--colon-offset-x",
    `${OVERLAY_CONFIG.colonOffsetX}px`
  );
  overlay.style.setProperty(
    "--overlay-font-size",
    `${OVERLAY_CONFIG.fontSizePx}px`
  );
  overlay.style.setProperty("--row-gap", `${OVERLAY_CONFIG.rowGapPx}px`);
  overlay.style.setProperty("--mask-width", `${OVERLAY_CONFIG.maskWidth}px`);
  overlay.style.setProperty("--mask-height", `${OVERLAY_CONFIG.maskHeight}px`);

  const dateValue = document.createElement("span");
  const timeValue = document.createElement("span");
  const rows = [
    { label: "ইস্যুর তারিখ", value: dateValue },
    { label: "ইস্যুর সময়", value: timeValue }
  ];

  for (const { label, value } of rows) {
    const row = document.createElement("div");
    row.className = "overlay-row";

    const labelElement = document.createElement("span");
    labelElement.className = "overlay-label";
    labelElement.textContent = label;

    value.className = "overlay-value";
    row.append(labelElement, value);
    overlay.appendChild(row);
  }

  function updateDateTime() {
    const dateTime = localDateTime();
    dateValue.textContent = `: ${dateTime.date}`;
    timeValue.textContent = `: ${dateTime.time}`;
  }

  updateDateTime();
  window.setInterval(updateDateTime, 1000);

  coordinateSpace.appendChild(overlay);
  pageWrapper.appendChild(coordinateSpace);
  return coordinateSpace;
}

function updateOverlayScale({ wrapper, overlay, viewport }) {
  if (!overlay) return;
  const scale = wrapper.clientWidth / viewport.width;
  overlay.style.transform = `scale(${scale})`;
}

function logPdfCoordinates(event, wrapper, viewport, pageNumber) {
  const bounds = wrapper.getBoundingClientRect();
  const scale = bounds.width / viewport.width;
  const [x, y] = viewport.convertToPdfPoint(
    (event.clientX - bounds.left) / scale,
    (event.clientY - bounds.top) / scale
  );
  console.log(`Page ${pageNumber} PDF coordinates:`, {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2))
  });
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
    wrapper.addEventListener("click", event => {
      logPdfCoordinates(event, wrapper, viewport, pageNumber);
    });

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
