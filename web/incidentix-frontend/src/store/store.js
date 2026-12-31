import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { incidentixApi } from './api/incidentixApi';
import consoleReducer from './slices/consoleSlice';
import toastReducer from './slices/toastSlice';

export const store = configureStore({
  reducer: {
    console: consoleReducer,
    toast: toastReducer,
    [incidentixApi.reducerPath]: incidentixApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(incidentixApi.middleware),
});

setupListeners(store.dispatch);
