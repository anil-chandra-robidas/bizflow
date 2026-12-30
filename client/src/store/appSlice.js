import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  initialized: true,
  mobileSidebarOpen: false,
};

const appSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    setMobileSidebarOpen(state, action) {
      state.mobileSidebarOpen = Boolean(action.payload);
    },
    toggleMobileSidebar(state) {
      state.mobileSidebarOpen = !state.mobileSidebarOpen;
    },
    closeMobileSidebar(state) {
      state.mobileSidebarOpen = false;
    },
  },
});

export const { setMobileSidebarOpen, toggleMobileSidebar, closeMobileSidebar } = appSlice.actions;

export const selectMobileSidebarOpen = (state) => state.app.mobileSidebarOpen;

export default appSlice.reducer;
