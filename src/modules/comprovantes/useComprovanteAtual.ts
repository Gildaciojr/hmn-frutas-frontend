"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mudancaDoComprovante, obterComprovante, type Comprovante } from "./comprovantes.service";

const INTERVALO_MS = 15_000;

/**
 * Mantém um comprovante aberto igual ao que está registrado. Se o pagamento for estornado em outro
 * aparelho, a nova versão substitui a exibida e o PDF anterior deixa de ser oferecido.
 */
export function useComprovanteAtual(inicial: Comprovante) {
  const [comprovante, setComprovante] = useState(inicial);
  const [aviso, setAviso] = useState("");
  const atual = useRef(inicial);
  const consultas = useRef({ iniciada: 0, aplicada: 0 });
  const { pagamentoId } = inicial;

  /** true quando o documento exibido continua valendo. Falha de conexão é repassada a quem chamou. */
  const verificar = useCallback(async (): Promise<boolean> => {
    const antes = atual.current;
    const ordem = ++consultas.current.iniciada;
    const novo = await obterComprovante(pagamentoId);
    // Uma resposta atrasada nunca desfaz outra mais recente.
    if (ordem > consultas.current.aplicada) {
      consultas.current.aplicada = ordem;
      if (novo.versao !== atual.current.versao) {
        setAviso(mudancaDoComprovante(atual.current, novo));
        atual.current = novo;
        setComprovante(novo);
      }
    }
    return atual.current.versao === antes.versao && novo.versao === antes.versao;
  }, [pagamentoId]);

  useEffect(() => {
    // Sem conexão a tela segue como está: baixar e compartilhar conferem de novo e bloqueiam.
    const conferir = () => {
      if (document.visibilityState === "visible") void verificar().catch(() => undefined);
    };
    const relogio = window.setInterval(conferir, INTERVALO_MS);
    window.addEventListener("focus", conferir);
    document.addEventListener("visibilitychange", conferir);
    return () => {
      window.clearInterval(relogio);
      window.removeEventListener("focus", conferir);
      document.removeEventListener("visibilitychange", conferir);
    };
  }, [verificar]);

  return { comprovante, aviso, verificar };
}
