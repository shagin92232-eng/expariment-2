const canvas = document.getElementById("issue-canvas");
const context = canvas.getContext("2d");

if (!context) {
  throw new Error("Unable to create the issue canvas context.");
}

function getDateTime(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dhaka",
      numberingSystem: "latn",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(date).map(({ type, value }) => [type, value])
  );

  return {
    date: `${parts.day}/${parts.month}/${parts.year.padStart(4, "0")}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`
  };
}

let dateTime = getDateTime(new Date());

function render() {
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = "#111111";
  context.fillRect(8, 186, 248, 2);

  context.fillStyle = "#111111";
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.font = '17px "Noto Sans Bengali"';
  context.fillText("ইস্যুর তারিখ", 72, 214);
  context.fillText("ইস্যুর সময়", 72, 238);

  context.textAlign = "left";
  context.font = '17px "Roboto"';
  context.fillText(`:${dateTime.date}`, 139, 214);
  context.fillText(`:${dateTime.time}`, 139, 236);
}

document.fonts.ready.then(render);

window.addEventListener("pageshow", event => {
  if (event.persisted) {
    dateTime = getDateTime(new Date());
    render();
  }
});
