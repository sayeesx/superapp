import { create } from 'zustand';

interface MobileUser {
  id: string;
  phoneE164: string;
  displayName: string;
  role: string;
}

interface SessionState {
  accessToken: string | null;
  user: MobileUser | null;
  city: string;
  setSession: (token: string, user: MobileUser) => void;
  clearSession: () => void;
  setCity: (city: string) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  accessToken: null,
  user: null,
  city: 'Kochi',
  setSession: (accessToken, user) => set({ accessToken, user }),
  clearSession: () => set({ accessToken: null, user: null }),
  setCity: (city) => set({ city }),
}));
