import axios, { AxiosRequestConfig, AxiosError, InternalAxiosRequestConfig } from "axios";
import { optimizeFormDataImages } from "../utils/mediaUploadOptimizer";

/**
 * ===============================
 * API ROOT RESOLUTION (PRO SAFE)
 * ===============================
 *
 * - In dev: localhost backend
 * - In production: VITE_API_URL (supports with or without /api suffix)
 */
const API_ROOT: string = (() => {
  if (typeof window !== "undefined") {
    const hostname = window.location.hostname;
    const protocol = window.location.protocol;

    // A) If accessing via direct IP address (e.g. 2.24.71.239) or localhost/127.0.0.1
    if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) || hostname === "localhost" || hostname === "127.0.0.1") {
      return `${protocol}//${hostname}:5000`;
    }

    // B) If explicit VITE_API_URL env var is set
    if (import.meta.env.VITE_API_URL) {
      return String(import.meta.env.VITE_API_URL);
    }

    // C) Production domain fallback
    if (hostname.includes("rootstunisia.com")) {
      return `${protocol}//server.rootstunisia.com`;
    }

    // D) Generic host fallback
    return `${protocol}//${hostname}:5000`;
  }

  return import.meta.env.VITE_API_URL || "https://server.rootstunisia.com";
})();

const NORMALIZED_API_ROOT = API_ROOT.replace(/\/+$/, "").replace(/\/api$/i, "");

/**
 * ===============================
 * AXIOS INSTANCE
 * ===============================
 */
export const api = axios.create({
  baseURL: `${NORMALIZED_API_ROOT}/api`,
  timeout: 15000,
  headers: {
    Accept: "application/json",
  },
  withCredentials: false, // JWT is via Authorization header (NOT cookies)
});

const dispatchAuthEvent = (name: string, detail: any) => {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  } catch {
    // ignore
  }
};

const getRequestPath = (value: any): string => {
  const raw = String(value || "");
  if (!raw) return "";
  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      return new URL(raw).pathname || raw;
    } catch {
      return raw;
    }
  }
  return raw.startsWith("/") ? raw : `/${raw}`;
};

const isAuthRequest = (config?: InternalAxiosRequestConfig): boolean => {
  const path = getRequestPath(config?.url);
  return (
    path.startsWith("/api/auth/login") ||
    path.startsWith("/auth/login") ||
    path.startsWith("/api/auth/signup") ||
    path.startsWith("/auth/signup") ||
    path.startsWith("/api/auth/refresh") ||
    path.startsWith("/auth/refresh")
  );
};

const isPublicGetRequest = (config?: InternalAxiosRequestConfig): boolean => {
  const method = String(config?.method || "get").toLowerCase();
  if (method !== "get") return false;

  const path = getRequestPath(config?.url);
  const publicPrefixes = [
    "/api/site-settings",
    "/site-settings",
    "/api/gallery",
    "/gallery",
    "/api/books",
    "/books",
    "/api/audios",
    "/audios",
    "/api/documents",
    "/documents",
    "/api/articles",
    "/articles",
    "/api/periods",
    "/periods",
    "/api/tier-features",
    "/tier-features",
    "/api/legal-content",
    "/legal-content",
    "/api/legal",
    "/legal",
    "/api/site-content",
    "/site-content",
    "/api/settings",
    "/settings",
    "/api/help",
    "/help",
    "/api/services",
    "/services",
    "/api/faq",
    "/faq",
    "/api/health",
    "/health",
  ];

  return publicPrefixes.some((prefix) => path.startsWith(prefix));
};

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem("token");
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (typeof FormData !== "undefined" && config.data instanceof FormData) {
      if (config.headers && typeof (config.headers as any).delete === "function") {
        (config.headers as any).delete("Content-Type");
      } else if (config.headers) {
        delete (config.headers as any)["Content-Type"];
      }
      config.timeout = Math.max(Number(config.timeout || 0), 180000);
      config.data = await optimizeFormDataImages(config.data);
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => {
    // Unwrap Nest TransformInterceptor envelope: { statusCode, message, data, meta }
    if (
      response.data &&
      typeof response.data === "object" &&
      !Array.isArray(response.data) &&
      "data" in response.data &&
      ("statusCode" in response.data || "meta" in response.data) &&
      Object.keys(response.data).length <= 6
    ) {
      const backendEnvelope = response.data as {
        data: unknown;
        meta?: unknown;
        message?: unknown;
        statusCode?: unknown;
      };
      response.data = backendEnvelope.data;
      (response as any).meta = backendEnvelope.meta;
      (response as any).envelopeMessage = backendEnvelope.message;
    }
    return response;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as AxiosRequestConfig & {
      _retry?: boolean;
    };

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isAuthRequest(originalRequest as InternalAxiosRequestConfig)) {
        return Promise.reject(error);
      }

      if (isPublicGetRequest(originalRequest as InternalAxiosRequestConfig)) {
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${token}`;
            }
            return api(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem("refreshToken");

      if (!refreshToken) {
        isRefreshing = false;
        processQueue(new Error("No refresh token available"), null);
        localStorage.removeItem("token");
        localStorage.removeItem("refreshToken");
        dispatchAuthEvent("roots:auth-session-expired", {
          status: 401,
          message: "No refresh token available",
        });
        return Promise.reject(error);
      }

      try {
        const response = await axios.post(
          `${NORMALIZED_API_ROOT}/api/auth/refresh`,
          { refreshToken }
        );

        const { access_token, token: newToken } = response.data;
        const finalToken = access_token || newToken;

        if (finalToken) {
          localStorage.setItem("token", finalToken);
          api.defaults.headers.common.Authorization = `Bearer ${finalToken}`;
          processQueue(null, finalToken);

          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${finalToken}`;
          }
          return api(originalRequest);
        } else {
          throw new Error("No token returned from refresh endpoint");
        }
      } catch (refreshError) {
        processQueue(refreshError, null);
        localStorage.removeItem("token");
        localStorage.removeItem("refreshToken");
        dispatchAuthEvent("roots:auth-session-expired", {
          status: 401,
          message: "Refresh token failed or expired",
        });
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    if (!error.response && error.request) {
      console.warn("❌ Network error:", error.message);
      (error as any).isConnectionError = true;
      (error as any).userMessage =
        "Cannot connect to the Roots Tunisia server. Please verify that the backend is reachable.";
    }

    if (!(error as any).userMessage) {
      const status = error.response?.status;
      const apiMessage = (error.response?.data as any)?.message;
      if (Array.isArray(apiMessage) && apiMessage.length > 0) {
        (error as any).userMessage = apiMessage.map(String).join(". ");
      } else if (typeof apiMessage === "string" && apiMessage.trim()) {
        (error as any).userMessage = apiMessage;
      } else if (status === 403) {
        (error as any).userMessage = "You do not have permission to perform this action.";
      } else if (status === 404) {
        (error as any).userMessage = "Requested resource was not found.";
      } else if (status === 500) {
        (error as any).userMessage = "A server error occurred. Please try again.";
      }
    }

    return Promise.reject(error);
  }
);

export default api;
