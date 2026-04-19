import { combineReducers } from "redux";
import authSlice from "./features/auth/slice";
import { baseApi } from "@redux/api/baseApi";
import storage from "redux-persist/lib/storage";

// Define slices object once
const slices = {
  auth: authSlice,
};

// Create reducers object from slices
const reducers = {
  ...Object.fromEntries(
    Object.entries(slices).map(([key, slice]) => [key, slice.reducer]),
  ),
  [baseApi.reducerPath]: baseApi.reducer,
};

const appReducer = combineReducers(reducers);

const rootReducer = (state, action) => {
  if (action.type === slices.auth.actions.logout.type) {
    storage.removeItem("persist:root");
    return appReducer(undefined, action);
  }
  return appReducer(state, action);
};

export default rootReducer;
