"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, LoaderCircle, X } from "lucide-react";

import { login } from "@/modules/auth/services/login";
import { useAuthStore } from "@/core/stores/useAuthStore";

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function LoginModal({ open, onClose, onSuccess }: Props) {
  // ================= STATES =================
  const [loginValue, setLoginValue] = useState("");
  const [senha, setSenha] = useState("");

  const [loading, setLoading] = useState(false);

  const [erro, setErro] = useState<string | null>(null);

  const [mostrarSenha, setMostrarSenha] = useState(false);

  // ================= REFS =================
  const loginRef = useRef<HTMLInputElement | null>(null);

  // ================= AUTO FOCUS =================
  useEffect(() => {
    if (!open) return;

    const timer = setTimeout(() => {
      loginRef.current?.focus();
    }, 180);

    return () => clearTimeout(timer);
  }, [open]);

  // ================= SCROLL LOCK =================
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // ================= ESC CLOSE =================
  useEffect(() => {
    if (!open) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open, loading, onClose]);

  // ================= SUBMIT =================
  async function handleLogin() {
    try {
      // ================= VALIDATION =================
      if (!loginValue.trim()) {
        setErro("Informe seu usuário ou e-mail");
        return;
      }

      if (!senha.trim()) {
        setErro("Informe sua senha");
        return;
      }

      // ================= LOADING =================
      setLoading(true);

      // ================= RESET =================
      setErro(null);

      // ================= AUTH =================
      const token = await login(loginValue.trim(), senha);

      // ================= STORE =================
      useAuthStore.getState().setToken(token);

      // ================= COOKIE =================
      document.cookie = `token=${token}; path=/; SameSite=Lax`;

      // ================= RESET FORM =================
      setLoginValue("");
      setSenha("");
      setMostrarSenha(false);

      // ================= SUCCESS =================
      onSuccess();
    } catch (err) {
      console.error("ERRO LOGIN:", err);

      setErro("Credenciais inválidas");
    } finally {
      // ================= FINALIZE =================
      setLoading(false);
    }
  }

  // ================= ENTER SUBMIT =================
  async function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();

      if (!loading) {
        await handleLogin();
      }
    }
  }

  if (!open) return null;

  const field =
    "w-full rounded-xl border border-[color:var(--border-strong)] bg-white px-3.5 text-[16px] text-[color:var(--foreground)] outline-none transition-colors focus:border-[color:var(--brand)] focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60 h-12";

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center overscroll-contain bg-black/50 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!loading) void handleLogin();
        }}
        className="hmn-login-card relative max-h-[92dvh] w-full max-w-[400px] overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+var(--safe-bottom))] shadow-xl sm:rounded-3xl sm:p-6"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          aria-label="Fechar"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--muted)] hover:bg-black/5 disabled:opacity-40"
        >
          <X size={20} aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center pt-1 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-hmn.png"
            alt="HMN Frutas"
            width={170}
            height={72}
            className="h-[64px] w-auto select-none object-contain"
          />
          <h2
            id="login-title"
            className="mt-4 text-[20px] font-semibold tracking-[-0.01em]"
          >
            Acessar o sistema
          </h2>
          <p className="mt-0.5 text-[13px] text-[color:var(--muted)]">
            Informe suas credenciais para continuar.
          </p>
        </div>

        <div className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="login-usuario"
              className="text-[12px] font-medium text-[color:var(--muted)]"
            >
              Usuário ou e-mail
            </label>
            <input
              id="login-usuario"
              ref={loginRef}
              type="text"
              value={loginValue}
              disabled={loading}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              onKeyDown={handleKeyDown}
              onChange={(e) => setLoginValue(e.target.value)}
              className={field}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="login-senha"
              className="text-[12px] font-medium text-[color:var(--muted)]"
            >
              Senha
            </label>
            <div className="relative">
              <input
                id="login-senha"
                type={mostrarSenha ? "text" : "password"}
                value={senha}
                disabled={loading}
                autoComplete="current-password"
                onKeyDown={handleKeyDown}
                onChange={(e) => setSenha(e.target.value)}
                className={`${field} pr-12`}
              />
              <button
                type="button"
                onClick={() => setMostrarSenha((value) => !value)}
                aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={mostrarSenha}
                className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-lg text-[color:var(--muted)] hover:text-[color:var(--foreground)]"
              >
                {mostrarSenha ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {erro && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
            >
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--brand)] text-[15px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading && (
              <LoaderCircle
                size={18}
                aria-hidden="true"
                className="animate-spin motion-reduce:animate-none"
              />
            )}
            {loading ? "Autenticando..." : "Entrar"}
          </button>
        </div>
      </form>
    </div>
  );
}
