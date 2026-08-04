import https from "./https";

class Services {
  static loginAsAdmin = (payload) => https.post("/auth/admin/login", payload);

  static loginAsTechnician = (payload) =>
    https.post("/auth/technician/login", payload);

  // New public clock-in endpoint accepting credentials
  static clockInTechnician = (payload) =>
    https.post("/auth/technician/clock-in", payload);

  // Protected clock-out endpoint
  static clockOutTechnician = () => https.post("/auth/technician/clock-out");

  static forgotPassword = (payload) =>
    https.post("/auth/forgot-password", payload);
  static resetPassword = (payload) =>
    https.post("/auth/reset-password", payload);
  static changePassword = (payload) =>
    https.post("/auth/change-password", payload);
  static logout = () => https.post("/auth/logout");
  static downloadFile = ({ type, filename }) =>
    https.get(`/uploads/${type}/${filename}`, {
      responseType: "blob",
    });
}

export default Services;
