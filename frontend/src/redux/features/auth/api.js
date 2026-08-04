import {
  loginAsAdmin,
  loginAsTechnician,
  clockInTechnician,
  clockOutTechnician,
  verifyMfa,
} from "./slice";

/**
 * AuthAPI serves as the entry point for components to dispatch
 * authentication-related thunks.
 */
const AuthAPI = {
  loginAsAdmin,
  loginAsTechnician,
  clockInTechnician,
  clockOutTechnician,
  verifyMfa,
};

export default AuthAPI;
