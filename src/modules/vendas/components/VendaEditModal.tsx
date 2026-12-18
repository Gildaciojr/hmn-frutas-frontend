"use client";

import { useModalFocus } from "@/shared/hooks/useModalFocus";
import { memo, useEffect, useRef, useState } from "react";

import { AnimatePresence, motion } from "framer-motion";

import { NovaVendaCard } from "./NovaVendaCard";

import { useClientes } from "@/modules/clientes/hooks/useClientes";

import { useClienteStore } from "@/modules/clientes/store/useClienteStore";

import type { Cliente } from "@/modules/clientes/services/clientes.service";

import { getVenda, type Venda } from "../services/vendas.service";
import { OperacaoSalva } from "@/shared/components/OperacaoSalva";
import type { OperacaoComRomaneio } from "@/shared/components/RomaneioDaOperacao";

interface Props {
  venda: Venda | null;

  open: boolean;

  onClose: () => void;
}

export const VendaEditModal = memo(function VendaEditModal({
  venda: vendaInicial,
  open,
  onClose,
}: Props) {
  const [salva, setSalva] = useState<OperacaoComRomaneio | null>(null);
  const [relida, setRelida] = useState<Venda | null>(null);
  const [edicao, setEdicao] = useState(0);
  /** Muda ao fechar: respostas de uma edição encerrada não alteram a próxima. */
  const sessaoRef = useRef(0);
  const venda = relida && relida.id === vendaInicial?.id ? relida : vendaInicial;
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus(open, () => { if (!saving) closeModal(); });
  const [ready, setReady] = useState(false);

  const [clientePreparado, setClientePreparado] = useState(false);

  const previousClienteRef = useRef<Cliente | null>(null);

  const previousClienteCapturedRef = useRef(false);

  const { clientes, loading } = useClientes(true);

  const selecionarCliente = useClienteStore(
    (state) => state.selecionarCliente,
  );

  useEffect(() => {
    if (!open) {
      setReady(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setReady(true);
    }, 120);

    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !venda) {
      setClientePreparado(false);
      return;
    }

    if (!previousClienteCapturedRef.current) {
      previousClienteRef.current =
        useClienteStore.getState().clienteSelecionado;

      previousClienteCapturedRef.current = true;
    }

    if (clientePreparado) {
      return;
    }

    if (venda.clienteId === null) {
      selecionarCliente(null);

      setClientePreparado(true);

      return;
    }

    if (loading) {
      setClientePreparado(false);
      return;
    }

    const clienteDaVenda = clientes.find(
      (cliente) => cliente.id === venda.clienteId,
    );

    if (!clienteDaVenda) {
      setClientePreparado(false);
      return;
    }

    selecionarCliente(clienteDaVenda);

    setClientePreparado(true);
  }, [
    clientePreparado,
    clientes,
    loading,
    open,
    selecionarCliente,
    venda,
  ]);

  function handleClose() { if (!saving) closeModal(); }

  async function mostrarResultado(gravada: Venda) {
    setSaving(false);
    const resultado = (registro: Venda): OperacaoComRomaneio => ({
      tipo: "VENDA",
      id: registro.id,
      versao: registro.updatedAt ?? Date.now(),
      numero: registro.numeroRomaneio,
      nome: registro.cliente?.nome ?? registro.clienteNomeSnapshot,
      telefone: registro.telefone?.trim() || registro.cliente?.telefone,
      semDocumento: registro.clienteId === null ? "Vincule um cliente à venda para gerar o romaneio." : undefined,
    });
    setSalva(resultado(gravada));
    // Identificação relida do servidor; se a leitura falhar, a gravação já está confirmada.
    const atual = await getVenda(gravada.id).catch(() => null);
    if (atual) setSalva((painel) => (painel?.id === atual.id ? resultado(atual) : painel));
  }

  /** Nova edição sempre parte do registro persistido, com a revisão atual. */
  async function editarNovamente() {
    if (!venda) return;
    const sessao = sessaoRef.current;
    const registro = await getVenda(venda.id);
    if (sessao !== sessaoRef.current) return;
    setRelida(registro);
    setClientePreparado(false);
    setEdicao((atual) => atual + 1);
    setSalva(null);
  }

  function closeModal() {
    sessaoRef.current += 1;
    setSaving(false);
    setSalva(null);
    setRelida(null);
    if (previousClienteCapturedRef.current) {
      selecionarCliente(previousClienteRef.current);
    }

    previousClienteRef.current = null;

    previousClienteCapturedRef.current = false;

    setClientePreparado(false);

    setReady(false);

    onClose();
  }

  return (
    <AnimatePresence>
      {open && venda && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
          className="
            fixed
            inset-0

            z-[9999]

            bg-black/50
            backdrop-blur-[2px]

            flex
            items-center
            justify-center

            p-2
            sm:p-4
          "
        >
          <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Editar venda" tabIndex={-1}
            initial={{
              opacity: 0,
              scale: 0.98,
              y: 10,
            }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              scale: 0.98,
              y: 10,
            }}
            transition={{
              duration: 0.18,
            }}
            onClick={(event) => event.stopPropagation()}
            className="
              w-full

              max-w-[1400px]

              h-[96dvh]
              sm:h-[95dvh]

              bg-white

              rounded-2xl
              sm:rounded-3xl

              shadow-2xl

              overflow-hidden

              flex
              flex-col
            "
          >
            {/* HEADER */}
            <div
              className="
                shrink-0

                px-4
                py-4

                sm:px-6
                sm:py-5

                border-b

                bg-white
              "
            >
              <h2
                className="
                  text-lg
                  sm:text-xl

                  font-semibold
                "
              >
                Editar Venda
              </h2>

              <p
                className="
                  mt-1

                  text-xs
                  sm:text-sm

                  text-gray-500
                "
              >
                Pedido: {venda.numeroPedido ?? "-"} • Romaneio:{" "}
                {venda.numeroRomaneio ?? "-"}
              </p>
            </div>

            {/* BODY */}
            <div
              className="
                flex-1

                overflow-y-auto
                overscroll-contain
                touch-pan-y

                px-2
                py-2

                sm:px-5
                sm:py-5
              "
            >
              {salva ? (
                <OperacaoSalva operacao={salva} onEditar={editarNovamente} onFechar={closeModal} />
              ) : ready && clientePreparado ? (
                <NovaVendaCard
                  key={`${venda.id}-${edicao}`}
                  mode="edit"
                  venda={venda}
                  onSuccess={(gravada) => void mostrarResultado(gravada)}
                  onSavingChange={setSaving}
                />
              ) : (
                <div
                  className="
                    h-full

                    flex
                    items-center
                    justify-center
                  "
                >
                  <div
                    className="
                      flex
                      items-center
                      gap-3

                      text-sm

                      text-slate-500
                    "
                  >
                    <div
                      className="
                        h-4
                        w-4

                        rounded-full

                        border-2
                        border-slate-300
                        border-t-slate-600

                        animate-spin
                      "
                    />
                    Carregando venda...
                  </div>
                </div>
              )}
            </div>

            {/* FOOTER */}
            <div
              className="
                shrink-0

                border-t

                bg-white

                p-3
                sm:p-4

                flex
                justify-end
              "
            >
              <button
                type="button"
                onClick={handleClose}
                className="
                  h-11

                  px-5

                  rounded-xl

                  border

                  text-sm
                  font-medium

                  hover:bg-gray-50

                  transition
                "
              >
                Fechar
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});
