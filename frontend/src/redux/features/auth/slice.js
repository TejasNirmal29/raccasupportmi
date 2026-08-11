import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import PREFIXES from "../../prefixes";
import Services from "@services";
import CommonHelpers from "@helpers/common";

const { NAME } = PREFIXES.AUTH;

const initialState = {
  loading: false,
  token: null,
  user: {},
  clockLog: null,
  clockedIn: false,
  error: null,
  success: null,
};

function applyAuthPayload(state, action) {
  const data = action.payload?.data;
  // MFA challenge responses have no session token yet
  if (data?.mfaRequired) {
    state.loading = false;
    state.error = null;
    state.success = action.payload?.message || null;
    return;
  }
  state.loading = false;
  state.token = data?.token || null;
  state.user = data?.user || {};
  state.clockLog = data?.clockLog || null;
  state.clockedIn = !!data?.clockedIn;
  state.success = action.payload?.message || "Success";
}

const authSlice = createSlice({
  name: NAME,
  initialState,
  reducers: {
    logout: (state) => {
      state.token = null;
      state.user = {};
      state.clockLog = null;
      state.clockedIn = false;
      state.error = null;
      state.success = null;
    },
    patchUser: (state, action) => {
      state.user = { ...state.user, ...action.payload };
    },
  },
  extraReducers: (builder) => {
    const handlePending = (state) => {
      state.loading = true;
      state.error = null;
    };
    const handleRejected = (state, action) => {
      state.loading = false;
      state.error =
        CommonHelpers.errorHandler(action.payload || action.error) ||
        "Operation failed";
    };

    const handleClockOutFulfilled = (state, action) => {
      state.loading = false;
      state.token = null;
      state.user = {};
      state.clockLog = null;
      state.clockedIn = false;
      state.success = action.payload?.message || "Clocked out successfully";
    };

    builder
      .addCase(loginAsAdmin.pending, handlePending)
      .addCase(loginAsAdmin.fulfilled, applyAuthPayload)
      .addCase(loginAsAdmin.rejected, handleRejected)
      .addCase(loginAsTechnician.pending, handlePending)
      .addCase(loginAsTechnician.fulfilled, applyAuthPayload)
      .addCase(loginAsTechnician.rejected, handleRejected)
      .addCase(clockInTechnician.pending, handlePending)
      .addCase(clockInTechnician.fulfilled, applyAuthPayload)
      .addCase(clockInTechnician.rejected, handleRejected)
      .addCase(verifyMfa.pending, handlePending)
      .addCase(verifyMfa.fulfilled, applyAuthPayload)
      .addCase(verifyMfa.rejected, handleRejected)
      .addCase(clockOutTechnician.pending, handlePending)
      .addCase(clockOutTechnician.fulfilled, handleClockOutFulfilled)
      .addCase(clockOutTechnician.rejected, handleRejected);
  },
});

export const loginAsAdmin = createAsyncThunk(
  "auth/loginAdmin",
  async (payload, { rejectWithValue }) => {
    try {
      const res = await Services.loginAsAdmin(payload);
      return res;
    } catch (error) {
      return rejectWithValue(error);
    }
  },
);

export const loginAsTechnician = createAsyncThunk(
  "auth/loginTechnician",
  async (payload, { rejectWithValue }) => {
    try {
      const res = await Services.loginAsTechnician(payload);
      return res;
    } catch (error) {
      return rejectWithValue(error);
    }
  },
);

export const clockInTechnician = createAsyncThunk(
  "auth/clockInTechnician",
  async (payload, { rejectWithValue }) => {
    try {
      const res = await Services.clockInTechnician(payload);
      return res;
    } catch (error) {
      return rejectWithValue(error);
    }
  },
);

export const verifyMfa = createAsyncThunk(
  "auth/verifyMfa",
  async (payload, { rejectWithValue }) => {
    try {
      const res = await Services.verifyMfa(payload);
      return res;
    } catch (error) {
      return rejectWithValue(error);
    }
  },
);

export const clockOutTechnician = createAsyncThunk(
  "auth/clockOutTechnician",
  async (payload, { rejectWithValue }) => {
    try {
      const res = await Services.clockOutTechnician(payload);
      return res;
    } catch (error) {
      return rejectWithValue(error);
    }
  },
);

export default authSlice;
export const { logout, patchUser } = authSlice.actions;
