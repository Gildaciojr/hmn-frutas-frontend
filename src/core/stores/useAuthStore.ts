import { SESSION_EXPIRED_KEY } from "@/core/session/session-expired";
import { create } from "zustand";
import { useClienteStore } from "@/modules/clientes/store/useClienteStore";
import { useFornecedorStore } from "@/modules/fornecedores/store/useFornecedorStore";

interface AuthState {
  token: string | null;
  hydrated: boolean;

  setToken: (token: string) => void;
  logout: () => void;
  hydrate: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  hydrated: false,

  setToken: (token) => {
    sessionStorage.removeItem(SESSION_EXPIRED_KEY);
    useClienteStore.getState().reset();
    useFornecedorStore.getState().reset();
    sessionStorage.setItem("hmn:session-epoch", crypto.randomUUID());
    sessionStorage.setItem("auth_token", token);

    localStorage.removeItem("auth_token");

    set({
      token,
      hydrated: true,
    });
    window.dispatchEvent(new Event("hmn:auth-change"));
  },

  logout: () => {
    useClienteStore.getState().reset();
    useFornecedorStore.getState().reset();
    sessionStorage.setItem("hmn:session-epoch", crypto.randomUUID());
    sessionStorage.removeItem("auth_token");
    localStorage.removeItem("auth_token");

    document.cookie =
      "token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";

    set({
      token: null,
    });
    window.dispatchEvent(new Event("hmn:auth-change"));
  },

  hydrate: () => {
    localStorage.removeItem("auth_token");

    const token = sessionStorage.getItem("auth_token");

    set({
      token,
      hydrated: true,
    });
  },
}));
