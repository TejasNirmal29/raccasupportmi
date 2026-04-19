import {
  loginAsAdmin,
  loginAsTechnician,
  clockInTechnician,
  clockOutTechnician,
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
};

export default AuthAPI;
