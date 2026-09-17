/**
 * src/api/http.js
 */
import axios from "axios";
import qs from "qs";
import { store } from "@redux/store";
import { logout, patchUser } from "@redux/features/auth/slice";

/**
 *
 * parse error response
 */
function parseError(messages) {
  const status = messages?.status;
  const responseStatus = messages?.response?.status;
  const dataStatus = messages?.response?.data?.status;
  const errorStatus = status || responseStatus || dataStatus;
  const responseData = messages?.response?.data;

  if (!messages) {
    return Promise.reject({ messages: ["Something went wrong!"] });
  }

  if (typeof messages === "string") {
    return Promise.reject({ status: errorStatus, messages: [messages] });
  }

  if (Array.isArray(messages)) {
    return Promise.reject({ status: errorStatus, messages });
  }

  if (typeof messages === "object") {
    const source = responseData || messages;
    const normalized =
      source.messages ||
      source.message ||
      source.error ||
      "Request failed";
    return Promise.reject({
      status: errorStatus,
      messages: Array.isArray(normalized) ? normalized : [normalized],
      data: source,
    });
  }

  return Promise.reject({
    status: errorStatus,
    messages: ["Something went wrong!"],
  });
}

/**
 * parse response
 */
function parseBody(response) {
  // Must be first — blob responses must bypass all parsing
  if (response.config?.responseType === "blob") {
    return response.data; // return raw blob, no processing
  }

  if (response.status >= 200 && response.status < 300) {
    return response.data;
  } else if (response.status >= 500) {
    return parseError("Internal Server Error");
  } else {
    return parseError(
      response.data.messages ?? response.data.message ?? "Request failed",
    );
  }
}
/**
 * axios instance
 */

let https = axios.create({
  baseURL: import.meta.env.VITE_BASE_URL,
  paramsSerializer: function (params) {
    return qs.stringify(params, { indices: false });
  },
});

function isPublicUnauthRequest(config) {
  const url = `${config?.url || ""}`;
  return (
    url.includes("/hr-forms/public") ||
    url.includes("/leads/public") ||
    url.includes("/customers/public") ||
    url.includes("/productCategories/public-options") ||
    url.includes("/branches/public-options")
  );
}

// request header
https.interceptors.request.use(
  (config) => {
    if (isPublicUnauthRequest(config)) {
      return config;
    }

    const state = store.getState();
    const token = state.auth?.token;

    config.headers = {
      ...config.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// response parse
https.interceptors.response.use(
  (response) => {
    return parseBody(response);
  },
  (error) => {
    const status = error?.response?.status;

    if (status === 401 && !isPublicUnauthRequest(error?.config)) {
      // Clear auth persist + branch scope only — leave unrelated localStorage intact
      localStorage.removeItem("persist:root");
      localStorage.removeItem("raccasupportmi:branch");
      store.dispatch(logout());
      return parseError({ status, response: error.response });
    }

    if (
      status === 403 &&
      error?.response?.data?.mfaEnrollmentRequired &&
      typeof window !== "undefined" &&
      !window.location.pathname.startsWith("/auth/mfa")
    ) {
      store.dispatch(patchUser({ mfaEnrollmentRequired: true }));
      window.location.assign("/auth/mfa");
      return parseError({ status, response: error.response });
    }

    if (error?.response) {
      return parseError({ status, response: error.response });
    }

    return parseError(error?.message || "Network error");
  },
);

export default https;
