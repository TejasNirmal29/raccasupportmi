import Constants from "@constants";
import dayjs from "dayjs";
class CommonHelpers {
  static errorHandler = (err) => {
    try {
      if (err?.messages?.length) {
        const message = err.messages[0];
        if (typeof message === "string") return message;
      }

      const message = err.messages[0];

      if (typeof message === "object") {
        if (message.errors) {
          return (
            message.errors.message ?? message.errors.msg ?? "Validation error"
          );
        }

        if (message.message) {
          return message.message;
        }

        if (message.error) {
          return (
            message.error?.message ?? message.error?.msg ?? "Unknown error"
          );
        }
      } else {
        return message;
      }
    } catch (error) {
      return "Error occurred while processing your request";
    }
  };
  static hasRole = (user, role) => {
    const validRoles = Object.values(Constants.Role);

    if (!validRoles.includes(role)) {
      console.warn(
        `Role "${role}" is not defined in Constants.Role. Valid roles are: ${validRoles.join(", ")}`,
      );
    }
    return user?.role === role;
  };
  static formatDate = (date) => {
    return dayjs(date).format("DD-MMM-YYYY");
  };
}

export default CommonHelpers;
