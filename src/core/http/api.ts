import axios from "axios";

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL, // 🔥 BACKEND CORRETO
  timeout: 10000,
});

// Mutações comerciais aguardam mais que consultas: o servidor pode levar até 15 s por tentativa
// de transação (até 3 tentativas de serialização). O cliente não deve desistir antes do servidor.
export const MUTATION_TIMEOUT_MS = 45000;
api.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toLowerCase();
  if (method !== "get" && method !== "head" && config.timeout === 10000) config.timeout = MUTATION_TIMEOUT_MS;
  return config;
});
