import https from "./https";

class Services {
  static loginAsAdmin = (payload) => https.post("/auth/admin/login", payload);

  static loginAsTechnician = (payload) =>
    https.post("/auth/technician/login", payload);

  // New public clock-in endpoint accepting credentials
  static clockInTechnician = (payload) =>
    https.post("/auth/technician/clock-in", payload);

  // Protected clock-out endpoint (body: { location })
  static clockOutTechnician = (payload) =>
    https.post("/auth/technician/clock-out", payload);

  static forgotPassword = (payload) =>
    https.post("/auth/forgot-password", payload);
  static resetPassword = (payload) =>
    https.post("/auth/reset-password", payload);
  static changePassword = (payload) =>
    https.post("/auth/change-password", payload);
  static logout = () => https.post("/auth/logout");

  static verifyMfa = (payload) => https.post("/auth/mfa/verify", payload);
  static mfaStatus = () => https.get("/auth/mfa/status");
  static mfaSetupStart = () => https.post("/auth/mfa/setup/start");
  static mfaSetupConfirm = (payload) =>
    https.post("/auth/mfa/setup/confirm", payload);
  static mfaDisable = (payload) => https.post("/auth/mfa/disable", payload);
  static mfaRegenerateBackup = (payload) =>
    https.post("/auth/mfa/backup-codes/regenerate", payload);

  static downloadFile = ({ type, filename, storedPath }) =>
    https.get(`/uploads/${type}/${encodeURIComponent(filename)}`, {
      params: storedPath ? { path: storedPath } : undefined,
      responseType: "blob",
    });
}

export default Services;
