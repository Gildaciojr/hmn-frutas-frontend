import { api } from "./api";

let interceptorInitialized = false;
let expiredToken: string | null = null;
let expirationHandler: (() => void) | undefined;
// Extrai, sem presumir o formato do erro, a requisição que recebeu 401.
function unauthorizedRequest(error: unknown): { url: string; authorization: unknown } | null {
  if (!error || typeof error !== "object" || !("response" in error) || !("config" in error)) return null;
  const { response, config } = error;
  if (!response || typeof response !== "object" || !("status" in response) || response.status !== 401) return null;
  if (!config || typeof config !== "object" || !("headers" in config) || !config.headers || typeof config.headers !== "object") return null;
  if (!("Authorization" in config.headers)) return null;
  const url = "url" in config && typeof config.url === "string" ? config.url : "";
  return { url, authorization: config.headers.Authorization };
}



export function setupInterceptor(
  getToken: () => string | null,
  onSessionExpired?: () => void,
) {
  expirationHandler = onSessionExpired;
  if (interceptorInitialized) {
    return;
  }

  interceptorInitialized = true;

  api.interceptors.request.use((config) => {
    const token = getToken();

    if (token && !config.headers?.Authorization) {
      config.headers = config.headers ?? {};

      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  });

  api.interceptors.response.use(response => {
    const method = response.config.method?.toLowerCase();
    if (method && ["post", "patch", "put", "delete"].includes(method) &&
      /^\/(compras|vendas|perdas|financeiro|clientes|fornecedores|despesas-operacionais)(\/|$)/.test(response.config.url ?? "") &&
      response.config.headers?.Authorization === `Bearer ${getToken()}`) {
      window.dispatchEvent(new Event("hmn:operation-confirmed"));
    }
    return response;
  }, (error: unknown) => {
    const request = unauthorizedRequest(error), token = getToken();
    if (request && token && expiredToken !== token && request.authorization === `Bearer ${token}` && !request.url.includes("/auth/login")) {
      expiredToken = token; expirationHandler?.();
    }
    return Promise.reject(error);
  });
}
