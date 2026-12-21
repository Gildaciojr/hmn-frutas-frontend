"use client";
import { OperacaoSalva } from "@/shared/components/OperacaoSalva";
import type { OperacaoComRomaneio } from "@/shared/components/RomaneioDaOperacao";
import { AvisoPagamentosEdicao } from "@/modules/gestao/AvisoPagamentosEdicao";
import { useModalFocus } from "@/shared/hooks/useModalFocus";

import { useEffect, useMemo, useRef, useState } from "react";
import { expectedVersion, type OperationalSnapshot } from "@/shared/utils/operational-version";
import { OperationReview } from "@/shared/components/OperationReview";
import { apiDecimalToInput } from "@/shared/utils/decimal-input";
import { purchaseCommercialRevision } from "@/shared/utils/commercial-revision";
import { ConfirmacaoComercial } from "@/shared/types/commercial-confirmation";
import { reconciliar, type ConflitoCampo } from "@/shared/utils/reconcile";
import { ConflitoCampos, formatarConflito } from "@/shared/components/ConflitoCampos";

import { isResultUncertain, isVersionConflict, operationalMessage } from "@/shared/utils/operational-message";
import { AnimatePresence, motion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";

import { getCompra, useCompra, useCompras, type Compra } from "../hooks/useCompras";

import {
  CompraForm,
  type CompraFormChangeHandler,
  type CompraFormValues,
} from "./CompraForm";

interface Props {
  compraId: string | null;

  open: boolean;

  onClose: () => void;
}

function toFormValues(compra: Compra): CompraFormValues {
  return {
    fornecedorId: compra.fornecedorId ?? "",

    fazendaFornecedorId: compra.fazendaFornecedorId ?? "",

    safra: compra.safra ?? "",

    dataCompra: compra.dataCompra?.slice(0, 10) ?? "",
    vencimento: compra.transacoes?.[0]?.vencimento?.slice(0, 10) ?? "",

    controleInterno: compra.controleInterno ?? false,

    qualidadeFruta: compra.qualidadeFruta ?? "",

    modeloCaminhao: compra.modeloCaminhao,

    placa: compra.placa ?? "",

    cargueiro: compra.cargueiro ?? "",

    motoristaNome: compra.motoristaNome ?? "",

    motoristaTelefone: compra.motoristaTelefone ?? "",

    numeroFolha: compra.numeroFolha ?? "",

    kgBruto: apiDecimalToInput(compra.kgBruto),

    quantidadeFrutas: String(compra.quantidadeFrutas ?? ""),

    tipoDesconto: compra.tipoDesconto,

    descontoPercentualAplicado: compra.descontoPercentualAplicado
      ? apiDecimalToInput(compra.descontoPercentualAplicado)
      : "",

    descontoKgManual: compra.descontoKgManual
      ? apiDecimalToInput(compra.descontoKgManual)
      : "",

    precoKg: String(Math.round(Number(compra.precoKg ?? 0) * 100)),

    despesas: String(Math.round(Number(compra.despesas ?? 0) * 100)),

    icmsOutros: String(Math.round(Number(compra.icmsOutros ?? 0) * 100)),

    descontoFinanceiro: String(Math.round(Number(compra.descontoFinanceiro ?? 0) * 100)),
    // Valor comercial (antes do desconto): é ele que se mantém ou negocia.
    valorTotalManual: String(Math.round((Number(compra.valorTotal) + Number(compra.descontoFinanceiro ?? 0)) * 100)),
    valorTotalAnterior: Number(compra.valorTotal) + Number(compra.descontoFinanceiro ?? 0),
    icmsNoCalculo: compra.icmsNoCalculo,
    icmsOutrosAnterior: String(Math.round(Number(compra.icmsOutros ?? 0) * 100)),

    editarValorFinal: true,

    caminhoes: String(compra.caminhoes ?? 1),

    observacoes: compra.observacoes ?? "",
    };
}

const CAMPOS_CENTAVOS_COMPRA: readonly string[] = ["precoKg", "despesas", "icmsOutros", "valorTotalManual", "descontoFinanceiro"];

const ROTULOS_CONFLITO: Partial<Record<keyof CompraFormValues, string>> = {
  fornecedorId: "Fornecedor", fazendaFornecedorId: "Fazenda", dataCompra: "Data da compra", vencimento: "Vencimento", numeroFolha: "Nº da folha",
  placa: "Placa", motoristaNome: "Motorista", kgBruto: "KG bruto", quantidadeFrutas: "Quantidade de frutas", tipoDesconto: "Tipo de desconto",
  descontoPercentualAplicado: "Desconto %", descontoKgManual: "Desconto KG", precoKg: "Preço por kg", despesas: "Despesas",
  icmsOutros: "ICMS/Outros", descontoFinanceiro: "Desconto (R$)", observacoes: "Observações", modeloCaminhao: "Modelo do caminhão", qualidadeFruta: "Qualidade",
};

export function CompraEditModal({ compraId, open, onClose }: Props) {
  ////////////////////////////////////////////////////////////
  // QUERY
  ////////////////////////////////////////////////////////////

  const { data: compra, isLoading } = useCompra(compraId ?? undefined);

  const { updateCompra, updating } = useCompras();
  const queryClient = useQueryClient();
  const [salva, setSalva] = useState<OperacaoComRomaneio | null>(null);
  const [edicao, setEdicao] = useState(0);
  const dialogRef = useModalFocus(open, () => { if (!updating) fechar(); });

  function fechar() {
    setSalva(null);
    onClose();
  }

  /** Nova edição sempre parte do registro persistido, com a revisão atual. */
  async function editarNovamente() {
    if (!compraId) return;
    await queryClient.fetchQuery({ queryKey: ["compra", compraId], queryFn: () => getCompra(compraId), staleTime: 0 });
    setEdicao((atual) => atual + 1);
    setSalva(null);
  }

  ////////////////////////////////////////////////////////////
  // FORM
  ////////////////////////////////////////////////////////////

  const initialValues = useMemo<CompraFormValues | null>(() => (compra ? toFormValues(compra) : null), [compra]);

  ////////////////////////////////////////////////////////////
  // RENDER
  ////////////////////////////////////////////////////////////

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            if (!updating) {
              fechar();
            }
          }}
          className="
            fixed
            inset-0
            z-[999]

            bg-black/40

            flex
            items-center
            justify-center

            p-4
          "
        >
          <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Editar compra" tabIndex={-1}
            initial={{
              opacity: 0,
              scale: 0.98,
            }}
            animate={{
              opacity: 1,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              scale: 0.98,
            }}
            onClick={(e) => e.stopPropagation()}
            className="
              w-full
              max-w-5xl

              max-h-[95vh]

              overflow-y-auto

              rounded-3xl

              bg-white

              shadow-2xl
            "
          >
            <div className="p-6 border-b">
              <h2
                className="
                  text-xl
                  font-semibold
                "
              >
                Editar Compra
              </h2>

              <p
                className="
                  text-sm
                  text-gray-500
                "
              >
                Compra ID: {compraId}
              </p>
            </div>

            <div className="p-6">
              {salva && <OperacaoSalva operacao={salva} onEditar={editarNovamente} onFechar={fechar} />}

              {!salva && isLoading && <div>Carregando compra...</div>}

              {!salva && !isLoading && compra && initialValues && (
                <CompraEditFormState
                  key={`${compra.id}-${edicao}`}
                  initialValues={initialValues}
                  snapshot={compra}
                  updating={updating}
                  onSubmit={async (payload) => {
                    try {
                      const gravada = await updateCompra({
                        id: compra.id,
                        payload,
                      });

                      const resultado = (registro: Compra): OperacaoComRomaneio => {
                        const fornecedor = registro.fornecedor ?? compra.fornecedor;
                        return {
                          tipo: "COMPRA",
                          id: compra.id,
                          versao: registro.updatedAt ?? Date.now(),
                          numero: registro.numeroFolha,
                          nome: fornecedor?.nome ?? "Fornecedor",
                          telefone: fornecedor?.telefone,
                        };
                      };
                      setSalva(resultado(gravada));
                      // Identificação relida do servidor; se a leitura falhar, a gravação já está confirmada.
                      void getCompra(compra.id)
                        .then((atual) => setSalva((painel) => (painel?.id === atual.id ? resultado(atual) : painel)))
                        .catch(() => undefined);
                    } catch (error) {
                      console.error(error);
                      // Resposta perdida: a gravação pode ter ocorrido; atualiza as telas ao fundo.
                      if (isResultUncertain(error)) {
                        void queryClient.invalidateQueries({ queryKey: ["compra", compra.id] });
                        void queryClient.invalidateQueries({ queryKey: ["compras"] });
                        void queryClient.invalidateQueries({ queryKey: ["carga", compra.id] });
                      }
                      throw error;
                    }
                  }}
                />
              )}
            </div>

            <div
              className="
                border-t

                p-4

                flex
                justify-end
              "
            >
              <button
                type="button"
                onClick={() => {
                  if (!updating) {
                    fechar();
                  }
                }}
                disabled={updating}
                className="
                  px-4
                  py-2

                  rounded-xl

                  border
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
}
function CompraEditFormState({
  initialValues,
  snapshot,
  updating,
  onSubmit,
}: {
  initialValues: CompraFormValues;
  snapshot: OperationalSnapshot & { id: string };

  updating: boolean;

  onSubmit: Parameters<typeof CompraForm>[0]["onSubmit"];
}) {
  const [originalValues, setOriginalValues] = useState(initialValues);
  const queryClient = useQueryClient();
  const [version, setVersion] = useState(() => expectedVersion(snapshot));
  const [conflict, setConflict] = useState(false);
  const [conflitos, setConflitos] = useState<ConflitoCampo<CompraFormValues>[]>([]);
  const [atual, setAtual] = useState<CompraFormValues | null>(null);
  const [confirmaPagamentos, setConfirmaPagamentos] = useState(false);
  const pagoNaCompra = (snapshot.transacoes ?? []).reduce((soma, titulo) => soma + Number(titulo.valorPago ?? 0), 0);
  const [values, setValues] = useState<CompraFormValues>(initialValues);
  const valuesRef = useRef(values);
  useEffect(() => {
    valuesRef.current = values;
  }, [values]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");

  const handleChange: CompraFormChangeHandler = (field, value) => {
    setValues((current) => {
      const next = { ...current, [field]: value };
      if (purchaseCommercialRevision(current) !== purchaseCommercialRevision(next) || (field === "valorTotalManual" && current.valorTotalManual !== value && current.confirmacaoComercial !== ConfirmacaoComercial.NEGOCIAR)) next.confirmacaoComercial = undefined;
      return next;
    });
  };

  return (
    <>
    {conflict && <OperationReview resource={`/compras/${snapshot.id}`} onReviewed={(reviewed) => {
      setVersion(reviewed); setConflict(false); setValues(current => ({ ...current, confirmacaoComercial: undefined }));
      // Mescla de três estados (base, rascunho, registro atual); conflitos são decididos pelo operador.
      void queryClient.fetchQuery({ queryKey: ["compra", snapshot.id], queryFn: () => getCompra(snapshot.id), staleTime: 0 }).then((registro) => {
        const fresh = toFormValues(registro);
        const resultado = reconciliar(originalValues, valuesRef.current, fresh);
        setValues({ ...resultado.mesclado, confirmacaoComercial: undefined });
        setConflitos(resultado.conflitos);
        setAtual(fresh);
        setOriginalValues(fresh);
      }).catch(() => setSubmitError("Não foi possível atualizar o formulário com os dados atuais. Feche e reabra a edição para recarregar."));
    }} />}
    <ConflitoCampos<CompraFormValues> conflitos={conflitos} rotulos={ROTULOS_CONFLITO} formatar={(campo, valor) => formatarConflito(campo, valor, CAMPOS_CENTAVOS_COMPRA)}
      onResolver={(campo, escolha) => { if (escolha === "servidor" && atual) setValues((current) => ({ ...current, [campo]: atual[campo], confirmacaoComercial: undefined })); setConflitos((lista) => lista.filter((c) => c.campo !== campo)); }} />
    <AvisoPagamentosEdicao tipo="compra" pago={pagoNaCompra} confirmado={confirmaPagamentos} onChange={setConfirmaPagamentos} />
    <CompraForm
      mode="edit"
      originalValues={originalValues}
      values={values}
      loading={updating || conflitos.length > 0}
      submitLabel="Salvar alterações"
      motivo={motivo}
      onMotivoChange={setMotivo}
      errorMessage={submitError}
      onChange={handleChange}
      onSubmit={async (payload) => {
        setSubmitError(null);
        try { await onSubmit({ ...payload, versaoEsperada: version, motivoAlteracao: motivo.trim() || undefined, ...(pagoNaCompra > 0 && confirmaPagamentos ? { confirmarComPagamentos: true, ...(payload.fornecedorId !== originalValues.fornecedorId ? { confirmarTitularidade: true } : {}) } : {}) }); }
        catch (error) {
          if (isVersionConflict(error) || isResultUncertain(error)) setConflict(true);
          setSubmitError(operationalMessage(error)); }
      }}
    />
    </>
  );
}
