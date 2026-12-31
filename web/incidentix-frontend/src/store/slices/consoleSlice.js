import { createSlice } from '@reduxjs/toolkit';

const TOKEN_KEY = 'incidentix_token';
const USER_KEY = 'incidentix_user';

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

const initialState = {
  token: readStoredToken(),
  user: readStoredUser(),
  sessionExpiredReason: '',
  sidebarCollapsed: false,
  selectedServerId: '',
  lastRefreshedAt: null,
};

const consoleSlice = createSlice({
  name: 'console',
  initialState,
  reducers: {
    setCredentials: (state, action) => {
      const { token, user } = action.payload || {};
      state.token = token || '';
      state.user = user || null;
      state.sessionExpiredReason = '';
      try {
        if (state.token) localStorage.setItem(TOKEN_KEY, state.token);
        if (state.user) localStorage.setItem(USER_KEY, JSON.stringify(state.user));
      } catch {
        // Ignore storage write errors in restricted contexts
      }
    },
    updateUser: (state, action) => {
      state.user = action.payload || null;
      try {
        if (state.user) {
          localStorage.setItem(USER_KEY, JSON.stringify(state.user));
        } else {
          localStorage.removeItem(USER_KEY);
        }
      } catch {
        // Ignore storage errors
      }
    },
    clearSession: (state) => {
      state.token = '';
      state.user = null;
      state.sessionExpiredReason = '';
      state.selectedServerId = '';
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      } catch {
        // Ignore storage errors
      }
    },
    expireSession: (state, action) => {
      if (!state.token) return;
      state.token = '';
      state.user = null;
      state.selectedServerId = '';
      state.sessionExpiredReason =
        action.payload || 'Your session expired or was revoked. Please sign in again.';
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      } catch {
        // Ignore storage errors
      }
    },
    clearSessionExpiredReason: (state) => {
      state.sessionExpiredReason = '';
    },
    setSelectedServerId: (state, action) => {
      state.selectedServerId = action.payload || '';
    },
    toggleSidebar: (state) => {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    markRefreshed: (state) => {
      state.lastRefreshedAt = new Date().toISOString();
    },
  },
});

export const {
  setCredentials,
  updateUser,
  clearSession,
  expireSession,
  clearSessionExpiredReason,
  setSelectedServerId,
  toggleSidebar,
  markRefreshed,
} = consoleSlice.actions;

export default consoleSlice.reducer;
