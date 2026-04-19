class Constants {
  static PLAN_LIMITS = {
    BASIC: { maxUsers: 0, maxManagers: 1 },
    PLUS: { maxUsers: 5, maxManagers: 2 },
    PRO: { maxUsers: 50, maxManagers: 5 },
  } as const;

  static PAGINATION = {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 10,
    MAX_MENU_LIMIT: 200,
    MAX_LIMIT: 100,
  } as const;
  static MAIL_TYPE = {
    FORGOT_PASS_OTP: "forget_pass_otp",
    WELCOME_INVITATION: "invitation",
    VERIFY_ACCOUNT_OTP: "verify_account_otp",
  } as const;
  static MAX_FILE_SIZE = 2 * 1024 * 1024;
  static ALLOWED_EXTENSIONS = new Set([
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".svg",
  ]);
}
export default Constants;
