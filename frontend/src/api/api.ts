const API_URL = "/api";

export async function detectObjects(file: File) {
  const formData = new FormData();

  formData.append("file", file);

  const response = await fetch(`${API_URL}/detect`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error("Detection failed");
  }

  return await response.json();
}
