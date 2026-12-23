import axios, { type InternalAxiosRequestConfig, isAxiosError } from "axios";

export const getErrorDetail = (error: unknown): string | null => {
  if (!isAxiosError<{ detail?: unknown }>(error)) return null;
  const detail = error.response?.data?.detail;
  return typeof detail === "string" ? detail : null;
};

export const buildUrl = (url: string, params?: Record<string, string>): string => {
  if (!params) return url;
  const query = new URLSearchParams(params).toString();
  return query ? `${url}?${query}` : url;
};

function authRequestInterceptor(config: InternalAxiosRequestConfig) {
  config.headers.Accept = "application/json";
  return config;
}

function createApiClient() {
  const client = axios.create();
  client.interceptors.request.use(authRequestInterceptor);
  client.interceptors.response.use((response) => response.data);
  return client;
}

export const api = createApiClient();
