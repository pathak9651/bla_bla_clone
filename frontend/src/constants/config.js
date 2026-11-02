export const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000/api";

export const SOCKET_URL = API_URL.replace(/\/api\/?$/, "");
