const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

const API_BASE_URL = configuredApiUrl
  ? configuredApiUrl.replace(/\/$/, "")
  : "";

const buildUrl = (path) => `${API_BASE_URL}${path}`;

const normalizeError = async (response) => {
  let payload = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (payload?.details?.length) {
    return payload.details.map((item) => item.message).join(" ");
  }

  return payload?.error || "Unable to shorten this URL right now.";
};

export const createShortUrl = async (payload) => {
  const response = await fetch(buildUrl("/api/shorten"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await normalizeError(response));
  }

  const result = await response.json();
  return result.data;
};

export const checkApiHealth = async () => {
  const response = await fetch(buildUrl("/health"));

  if (!response.ok) {
    throw new Error("API is unavailable");
  }

  return response.json();
};
