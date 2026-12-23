const config = window.PARTY_CONFIG;

document.getElementById("partyTitle").textContent = config.partyTitle;

const photoInput = document.getElementById("photoInput");
const preview = document.getElementById("preview");
const pickerIcon = document.getElementById("pickerIcon");
const pickerText = document.getElementById("pickerText");
const changeHint = document.getElementById("changeHint");
const captionInput = document.getElementById("captionInput");
const uploadBtn = document.getElementById("uploadBtn");
const statusEl = document.getElementById("status");

let selectedFile = null;

photoInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  selectedFile = file;

  const reader = new FileReader();
  reader.onload = (evt) => {
    preview.src = evt.target.result;
    preview.style.display = "block";
    pickerIcon.style.display = "none";
    pickerText.style.display = "none";
    changeHint.style.display = "block";
    uploadBtn.disabled = false;
    setStatus("", "");
  };
  reader.readAsDataURL(file);
});

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;

      if (width > config.maxDimension || height > config.maxDimension) {
        const ratio = Math.min(
          config.maxDimension / width,
          config.maxDimension / height
        );
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("Image compression failed"));
          resolve(new File([blob], "photo.jpg", { type: "image/jpeg" }));
        },
        "image/jpeg",
        config.jpegQuality
      );
    };

    img.onerror = reject;
    img.src = url;
  });
}

function setStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className = "status " + (type || "");
}

function resetForm() {
  selectedFile = null;
  photoInput.value = "";
  captionInput.value = "";
  preview.style.display = "none";
  changeHint.style.display = "none";
  pickerIcon.style.display = "block";
  pickerText.style.display = "block";
  uploadBtn.textContent = "Send Another Photo ✨";
}

uploadBtn.addEventListener("click", async () => {
  if (!selectedFile) return;

  uploadBtn.disabled = true;
  uploadBtn.textContent = "Sending to TV...";
  setStatus("Compressing & uploading...", "");

  try {
    const compressed = await compressImage(selectedFile);
    const formData = new FormData();
    formData.append("image", compressed);
    formData.append("caption", captionInput.value.trim());

    const res = await fetch(`/api/collections/${config.collection}/records`, {
      method: "POST",
      body: formData
    });

    if (!res.ok) {
      throw new Error(`Upload failed with status ${res.status}`);
    }

    setStatus("✅ You're on the big screen!", "success");
    resetForm();
  } catch (err) {
    console.error(err);
    setStatus("Oops! Could not send photo. Please try again.", "error");
    uploadBtn.disabled = false;
    uploadBtn.textContent = "Send to TV ✨";
  }
});
