import { configureStore } from '@reduxjs/toolkit'
import { incidentixApi } from './api/incidentixApi'
import consoleReducer from './slices/consoleSlice'

export const store = configureStore({
  reducer: {
    console: consoleReducer,
    [incidentixApi.reducerPath]: incidentixApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(incidentixApi.middleware),
})
