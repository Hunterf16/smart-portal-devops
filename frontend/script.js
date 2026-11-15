function toast(message, type) {
  var existing = document.getElementById("se-toast");
  if (existing) {
    existing.remove();
  }

  var el = document.createElement("div");
  el.id = "se-toast";
  el.textContent = message;
  el.style.position = "fixed";
  el.style.bottom = "24px";
  el.style.left = "50%";
  el.style.transform = "translateX(-50%)";
  el.style.padding = "14px 22px";
  el.style.borderRadius = "10px";
  el.style.color = "white";
  el.style.fontWeight = "600";
  el.style.fontSize = "14px";
  el.style.boxShadow = "0 6px 20px rgba(0,0,0,0.2)";
  el.style.zIndex = "9999";
  el.style.background = type === "error"
    ? "#e63946"
    : "linear-gradient(90deg, #0077b6, #00c9a7)";

  document.body.appendChild(el);

  setTimeout(function () {
    el.remove();
  }, 3500);
}
