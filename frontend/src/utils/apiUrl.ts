const configuredApiUrl = String(import.meta.env.VITE_API_URL || "").trim();

export const getApiBaseUrl = () => {
  const fallback = import.meta.env.DEV
    ? "http://localhost:3000"
    : window.location.origin;
  return (configuredApiUrl || fallback).replace(/\/+$/, "").replace(/\/api$/i, "");
};

export const apiUrl = (path: string) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
};
