import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuthUser, TokenResponse } from "../../../../shared/types";
import { storeTokens, clearTokens, api } from "../../../../shared/utils/apiClient";

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  fetchMe: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isLoading: false,

      login: async (username, password) => {
        set({ isLoading: true });
        try {
          const tokens = await api.post<TokenResponse>("/auth/login", { username, password });
          storeTokens(tokens);
          const user = await api.get<AuthUser>("/auth/me");
          set({ user, isLoading: false });
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      logout: () => {
        clearTokens();
        set({ user: null });
      },

      fetchMe: async () => {
        try {
          const user = await api.get<AuthUser>("/auth/me");
          set({ user });
        } catch {
          clearTokens();
          set({ user: null });
        }
      },
    }),
    {
      name: "election-auth",
      partialize: (state) => ({ user: state.user }),
    }
  )
);
