import { createSlice } from '@reduxjs/toolkit';

let nextToastId = 1;

const toastSlice = createSlice({
  name: 'toast',
  initialState: {
    items: [],
  },
  reducers: {
    pushToast: (state, action) => {
      const { type = 'info', title, description } = action.payload || {};
      const id = `toast-${nextToastId++}`;
      state.items.push({ id, type, title, description });
      if (state.items.length > 4) {
        state.items.shift();
      }
    },
    dismissToast: (state, action) => {
      state.items = state.items.filter((t) => t.id !== action.payload);
    },
  },
});

export const { pushToast, dismissToast } = toastSlice.actions;
export default toastSlice.reducer;
