export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4001/api";

export const SOCKET_URL = API_URL.replace(/\/api\/?$/, "");
