import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface PreferencesState {
  themeMode: ThemeMode;
}

// The app opens in the light theme. The phone's dark setting is not followed until dark is restored.
const initialState: PreferencesState = { themeMode: 'system' };

export const preferencesSlice = createSlice({
  name: 'preferences',
  initialState,
  reducers: {
    themeModeSet(state, action: PayloadAction<ThemeMode>) {
      state.themeMode = action.payload;
    },
  },
});

export const { themeModeSet } = preferencesSlice.actions;
export const preferencesReducer = preferencesSlice.reducer;
