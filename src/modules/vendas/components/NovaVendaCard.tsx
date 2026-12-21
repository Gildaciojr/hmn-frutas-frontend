"use client";
import { descontoInvalido, MENSAGEM_DESCONTO_INVALIDO, valorComDesconto } from "@/shared/utils/desconto-financeiro";
import { previewMoneyProduct } from "@/shared/utils/decimal-preview";
import { ModalidadeVendaSelector } from "@/shared/components/ModalidadeVendaSelector";
import { ResponsabilidadeFreteSelector } from "@/shared/components/ResponsabilidadeFreteSelector";
import { custoPrevistoDaEmpresa, isResponsabilidadeFrete, previewTotalComResponsabilidade, rotuloResponsabilidade, type ResponsabilidadeFrete } from "@/shared/utils/responsabilidade-frete";
import { composicaoRegraAtual, REGRA_FRETE_ATUAL, modalidadeOuPadrao, previewTotalVenda, type ModalidadeVenda } from "@/shared/utils/venda-modalidade";
import { getCarga } from '@/modules/cargas/cargas.service';
import { CargaOrigemPicker } from './CargaOrigemPicker';
import { acknowledgeResolvedCreation } from '@/shared/utils/durable-creation';
import { isResultUncertain, isVersionConflict, operationalMessage } from '@/shared/utils/operational-message';
import { expectedVersion, type ExpectedVersion } from "@/shared/utils/operational-version";
import { OperationReview } from "@/shared/components/OperationReview";
import { PendingCreation } from "@/shared/components/PendingCreation";
import { FormStepFooter, FormStepper, PendingFields, ReviewList, SummaryPair, formatKgDisplay } from "@/ui/forms/FormSteps";
import { resetDraftTracking } from "@/ui/layout/AppNavigation";

import { parseMoneyInput, normalizeMoneyEdit, moneyInputDigits } from "@/shared/utils/money-input";
import { handleMaskedChange, maskInteger, maskWeight, displayInteger, displayWeight, parseWeightInput, parseIntegerInput } from "@/shared/utils/weight-input";
import { apiDecimalToInput, parseDecimalInput, parseOptionalDecimalInput, formatWeightBR } from "@/shared/utils/decimal-input";
import { ConfirmacaoComercial } from "@/shared/types/commercial-confirmation";
import { CommercialConfirmation } from "@/shared/components/CommercialConfirmation";
import { getBusinessTodayYmd, formatOperationalDate } from "@/shared/utils/report-period";

import { useEffect, useMemo, useRef, useState } from "react";

import { api } from "@/core/http/api";

import { RomaneioShareActions, type RomaneioShareActionsProps } from "@/shared/components/RomaneioShareActions";

import { motion } from "framer-motion";

import { ClienteSelect } from "@/modules/clientes/components/ClienteSelect";

import { useClienteStore } from "@/modules/clientes/store/useClienteStore";

import { useVendaMutations } from "../hooks/useVendas";
import { AvisoPagamentosEdicao } from "@/modules/gestao/AvisoPagamentosEdicao";

import { getVenda, type CreateVendaPayload, type Venda } from "../services/vendas.service";
import { reconciliar, type ConflitoCampo } from "@/shared/utils/reconcile";
import { getClientesHistoricos, type Cliente } from "@/modules/clientes/services/clientes.service";
import { ConflitoCampos, formatarConflito } from "@/shared/components/ConflitoCampos";

const VENDA_STEPS = [
  { label: "Cliente" },
  { label: "Transporte" },
  { label: "Mercadoria e pesos" },
  { label: "Valores" },
  { label: "Revisão" },
] as const;

type ModeloCaminhaoVenda = "TRUCK" | "BITRUCK" | "CARRETA";

type QualidadeCompra = "GRAUDA" | "MEDIA" | "MIUDA";

type VendaSubmitMode = "NORMAL" | "SEM_CLIENTE";

interface CompraOrigemOption {
  saldoNominalExatoKg?: string; estoqueGlobalDisponivelExatoKg?: string; disponibilidadeMaximaExataKg?: string; disponibilidadeMaximaKg?: number;
  id: string;

  numeroFolha?: string | null;

  placa: string;

  modeloCaminhao: ModeloCaminhaoVenda;

  motoristaNome?: string | null;

  motoristaTelefone?: string | null;

  kgBruto: number;

  descontoKgCalculado: number;

  quantidadeFrutas: number;

  mediaFruta: number;

  qualidadeFruta?: QualidadeCompra | null;

  status: "ABERTA" | "FECHADA" | "CANCELADA";

  dataCompra: string;
}
interface ApiResponse<T> {
  success: boolean;
  data: T;
}

const ROTULOS_VENDA = {
  clienteId: "Cliente",
  numeroPedido: "Nº do pedido", numeroRomaneio: "Nº do romaneio", dataVenda: "Data da venda", localEntrega: "Local de entrega", cidade: "Cidade",
  produto: "Produto", qualidade: "Qualidade", motoristaNome: "Motorista", motoristaTelefone: "Telefone do motorista", telefone: "Telefone",
  placa: "Placa", modeloCaminhao: "Modelo do caminhão", pesoBruto: "Peso bruto", pesoDesconto: "Peso descontado", quantidadeFrutas: "Quantidade de frutas",
  precoMelanciaInput: "Preço por kg", modalidade: "Modalidade", freteTotalInput: "Frete", icmsInput: "ICMS/Outros", descontoInput: "Desconto (R$)", observacoes: "Observações",
};

interface NovaVendaCardProps {
  mode?: "create" | "edit";
  venda?: Venda | null;
  onSuccess?: (vendaSalva: Venda) => void;
  onSavingChange?: (saving: boolean) => void;
}

export function NovaVendaCard({
  mode = "create",
  venda: incomingVenda = null,
  onSuccess,
  onSavingChange,
}: NovaVendaCardProps) {
  const snapshotRef = useRef<Venda | null>(incomingVenda);
  if (snapshotRef.current?.id !== incomingVenda?.id) snapshotRef.current = incomingVenda;
  const venda = snapshotRef.current;
  const isEditMode = mode === "edit" && !!venda;
  const [version, setVersion] = useState<ExpectedVersion | undefined>();
  const [conflict, setConflict] = useState(false);
  const [negotiating, setNegotiating] = useState(false);
  // Etapa visual (somente apresentação abaixo de 1280 px; não afeta dados nem envio).
  const [formStep, setFormStep] = useState(1);
  const formRootId = isEditMode ? "venda-form-edicao" : "venda-form-nova";

  function goToStep(step: number) {
    setFormStep(step);
    document.getElementById(`${formRootId}-etapas`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  const [motivoAlteracao,setMotivoAlteracao]=useState('');
  const [confirmaPagamentos,setConfirmaPagamentos]=useState(false);
  // Pagamento registrado por outro operador durante a edição também precisa da confirmação explícita.
  const [titulosAtuais, setTitulosAtuais] = useState<Venda["transacoes"]>(undefined);
  const pagoNaVenda = isEditMode ? (titulosAtuais ?? venda?.transacoes ?? []).reduce((soma, titulo) => soma + Number(titulo.valorPago ?? 0), 0) : 0;
  const [confirmacaoComercial, setConfirmacaoComercial] = useState<ConfirmacaoComercial | undefined>();
  const [valorNegociadoInput, setValorNegociadoInput] = useState("");
  const [modalidade, setModalidade] = useState<ModalidadeVenda>("VENDA_COLOCADA");
  // Nova regra de frete (06IJ.13): novas vendas começam em "Sem frete"; vendas antigas ficam nulas e seguem a regra legada.
  const [responsabilidade, setResponsabilidade] = useState<ResponsabilidadeFrete | null>(null);
  const [custoTransportadorInput, setCustoTransportadorInput] = useState("");
  ////////////////////////////////////////////////////////////
  // CLIENTE
  ////////////////////////////////////////////////////////////

  const cliente = useClienteStore((state) => state.clienteSelecionado);

  ////////////////////////////////////////////////////////////
  // MUTATION
  ////////////////////////////////////////////////////////////

  const { createVenda, updateVenda, creating, updating } = useVendaMutations();

  const submissionRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const saving = creating || updating || submitting;
  useEffect(() => { onSavingChange?.(saving); }, [saving, onSavingChange]);

  ////////////////////////////////////////////////////////////
  // IDENTIFICAÇÃO
  ////////////////////////////////////////////////////////////

  const [numeroPedido, setNumeroPedido] = useState("");

  const [numeroRomaneio, setNumeroRomaneio] = useState("");

  const [numeroVendaManual, setNumeroVendaManual] = useState(false);

  const [dataVenda, setDataVenda] = useState(
    getBusinessTodayYmd,
  );

  ////////////////////////////////////////////////////////////
  // ENTREGA
  ////////////////////////////////////////////////////////////

  const [localEntrega, setLocalEntrega] = useState("");

  const [cidade, setCidade] = useState("");

  ////////////////////////////////////////////////////////////
  // PRODUTO
  ////////////////////////////////////////////////////////////

  const [produto, setProduto] = useState("MELANCIA");

  const [qualidade, setQualidade] = useState("MANCHESTER");

  ////////////////////////////////////////////////////////////
  // MOTORISTA / CAMINHÃO
  ////////////////////////////////////////////////////////////

  const [motoristaNome, setMotoristaNome] = useState("");

  const [motoristaTelefone, setMotoristaTelefone] = useState("");

  const [telefone, setTelefone] = useState("");

  const [placa, setPlaca] = useState("");

  const [selectedOrigin, setSelectedOrigin] = useState<CompraOrigemOption | null>(null);
  const [cargaPickerOpen, setCargaPickerOpen] = useState(false);
  const placaInputRef = useRef<HTMLInputElement>(null);
  const placaManualRef = useRef(false);
  // Intencao ativa de escolha de carga: respostas antigas (fechar, placa manual, nova escolha, desmontar) sao descartadas.
  const origemIntentRef = useRef(0);
  useEffect(() => () => { origemIntentRef.current += 1; }, []);
  const [originLoading, setOriginLoading] = useState(false);
  const contextOrigin = useRef<string | null>(null);
  const [compraOrigemId, setCompraOrigemId] = useState<string | null>(null);

  const [compraOrigemNumeroFolha, setCompraOrigemNumeroFolha] = useState<
    string | null
  >(null);

  const [comprasOrigemOptions, setComprasOrigemOptions] = useState<
    CompraOrigemOption[]
  >([]);

  const [buscandoComprasOrigem, setBuscandoComprasOrigem] = useState(false);

  const [erroBuscaOrigem, setErroBuscaOrigem] = useState<string | null>(null);

  const [modeloCaminhao, setModeloCaminhao] = useState<
    ModeloCaminhaoVenda | ""
  >("");

  ////////////////////////////////////////////////////////////
  // PESAGEM
  ////////////////////////////////////////////////////////////

  const [pesoBruto, setPesoBruto] = useState("");

  const [pesoDesconto, setPesoDesconto] = useState("");

  const [quantidadeFrutas, setQuantidadeFrutas] = useState("");
  const [informacoesAdicionaisAbertas, setInformacoesAdicionaisAbertas] = useState<boolean | null>(null);

  ////////////////////////////////////////////////////////////
  // FINANCEIRO
  ////////////////////////////////////////////////////////////

  const [precoMelanciaInput, setPrecoMelanciaInput] = useState("");

  const [freteTotalInput, setFreteTotalInput] = useState("");
  const [icmsInput, setIcmsInput] = useState("");
  const [descontoInput, setDescontoInput] = useState("");
  const [vencimento, setVencimento] = useState("");

  ////////////////////////////////////////////////////////////
  // STATUS
  ////////////////////////////////////////////////////////////

////////////////////////////////////////////////////////////
  // OBS
  ////////////////////////////////////////////////////////////

  const [observacoes, setObservacoes] = useState("");
  const informacoesAdicionaisPreenchidas = parseMoneyInput(icmsInput) !== 0 || parseMoneyInput(descontoInput) !== 0 || vencimento !== "" || observacoes.trim() !== "";

  ////////////////////////////////////////////////////////////
  // CONTROLE
  ////////////////////////////////////////////////////////////

  const [error, setError] = useState<string | null>(null);

  const [success, setSuccess] = useState(false);

  const [successClientePendente, setSuccessClientePendente] = useState(false);

  const [romaneioSalvo, setRomaneioSalvo] = useState<RomaneioShareActionsProps | null>(null);

  const [confirmandoSemCliente, setConfirmandoSemCliente] = useState(false);

  const hydratedVendaIdRef = useRef<string | null>(null);

  const buscaOrigemRequestRef = useRef(0);

  const clientesAtuaisRef = useRef<Cliente[]>([]);

  type CamposVenda = {
    clienteId: string;
    numeroPedido: string; numeroRomaneio: string; dataVenda: string; localEntrega: string; cidade: string; produto: string; qualidade: string;
    motoristaNome: string; motoristaTelefone: string; telefone: string; placa: string; modeloCaminhao: typeof modeloCaminhao;
    pesoBruto: string; pesoDesconto: string; quantidadeFrutas: string; precoMelanciaInput: string; modalidade: ModalidadeVenda;
    freteTotalInput: string; icmsInput: string; descontoInput: string; observacoes: string;
  };
  const camposDaVenda = (v: Venda): CamposVenda => ({
    clienteId: v.clienteId ?? "", numeroPedido: v.numeroPedido ?? "", numeroRomaneio: v.numeroRomaneio ?? "",
    dataVenda: v.dataVenda ? v.dataVenda.slice(0, 10) : getBusinessTodayYmd(),
    localEntrega: v.localEntrega ?? "", cidade: v.cidade ?? "", produto: v.produto ?? "MELANCIA", qualidade: v.qualidade ?? "MANCHESTER",
    motoristaNome: v.motoristaNome ?? "", motoristaTelefone: v.motoristaTelefone ?? "", telefone: v.telefone ?? "",
    placa: v.placa ? normalizarPlaca(v.placa) : "", modeloCaminhao: v.modeloCaminhao ?? "",
    pesoBruto: apiDecimalToInput(v.pesoBruto), pesoDesconto: apiDecimalToInput(v.pesoDesconto),
    quantidadeFrutas: String(Math.trunc(Number(v.quantidadeFrutas ?? 0))),
    precoMelanciaInput: String(Math.round(Number(v.precoMelancia ?? 0) * 100)), modalidade: modalidadeOuPadrao(v.modalidadeVenda),
    freteTotalInput: String(Math.round(Number(v.freteTotal ?? 0) * 100)), icmsInput: String(Math.round(Number(v.icmsOutros ?? 0) * 100)),
    descontoInput: String(Math.round(Number(v.descontoFinanceiro ?? 0) * 100)),
    observacoes: v.observacoes ?? "",
  });
  const camposLocais = (): CamposVenda => ({
    clienteId: cliente?.id ?? "", numeroPedido, numeroRomaneio, dataVenda, localEntrega, cidade, produto, qualidade, motoristaNome, motoristaTelefone, telefone, placa,
    modeloCaminhao, pesoBruto, pesoDesconto, quantidadeFrutas, precoMelanciaInput, modalidade, freteTotalInput, icmsInput, descontoInput, observacoes,
  });
  const aplicarCampo = <K extends keyof CamposVenda>(campo: K, valor: CamposVenda[K]) => {
    const setters: { [C in keyof CamposVenda]: (v: CamposVenda[C]) => void } = {
      clienteId: (id) => {
        const escolhido = clientesAtuaisRef.current.find((c) => c.id === id);
        if (escolhido) useClienteStore.getState().selecionarCliente(escolhido);
        else if (!id) useClienteStore.getState().selecionarCliente(null);
      },
      numeroPedido: setNumeroPedido, numeroRomaneio: setNumeroRomaneio, dataVenda: setDataVenda, localEntrega: setLocalEntrega, cidade: setCidade,
      produto: setProduto, qualidade: setQualidade, motoristaNome: setMotoristaNome, motoristaTelefone: setMotoristaTelefone, telefone: setTelefone,
      placa: setPlaca, modeloCaminhao: setModeloCaminhao, pesoBruto: setPesoBruto, pesoDesconto: setPesoDesconto, quantidadeFrutas: setQuantidadeFrutas,
      precoMelanciaInput: setPrecoMelanciaInput, modalidade: setModalidade, freteTotalInput: setFreteTotalInput, icmsInput: setIcmsInput, descontoInput: setDescontoInput, observacoes: setObservacoes,
    };
    setters[campo](valor);
  };
  const baseVendaRef = useRef<CamposVenda | null>(null);
  const atualVendaRef = useRef<CamposVenda | null>(null);
  const [conflitosVenda, setConflitosVenda] = useState<ConflitoCampo<CamposVenda>[]>([]);
  const reconciliarComRegistroAtual = async () => {
    if (!venda || !baseVendaRef.current) return;
    try {
      const registro = await getVenda(venda.id);
      const fresh = camposDaVenda(registro);
      // Titularidade alterada por outro operador: adota ou pergunta, nunca sobrescreve em silêncio.
      if (fresh.clienteId !== baseVendaRef.current.clienteId) clientesAtuaisRef.current = await getClientesHistoricos();
      setTitulosAtuais(registro.transacoes);
      const resultado = reconciliar(baseVendaRef.current, camposLocais(), fresh);
      (Object.keys(resultado.mesclado) as (keyof CamposVenda)[]).forEach((campo) => aplicarCampo(campo, resultado.mesclado[campo]));
      atualVendaRef.current = fresh;
      baseVendaRef.current = fresh;
      setConflitosVenda(resultado.conflitos);
    } catch {
      setError("Não foi possível atualizar o formulário com os dados atuais. Feche e reabra a edição para recarregar.");
    }
  };

  useEffect(() => {
    if (!isEditMode || !venda) {
      hydratedVendaIdRef.current = null;
      return;
    }

    if (hydratedVendaIdRef.current === venda.id) {
      return;
    }

    hydratedVendaIdRef.current = venda.id;
    baseVendaRef.current = camposDaVenda(venda);
    setVersion(expectedVersion(venda));
    setConfirmacaoComercial(undefined);
    setValorNegociadoInput("");

    buscaOrigemRequestRef.current += 1;

    setNumeroPedido(venda.numeroPedido ?? "");

    setNumeroRomaneio(venda.numeroRomaneio ?? "");

    setNumeroVendaManual(!venda.compraOrigemId);

    setDataVenda(
      venda.dataVenda
        ? venda.dataVenda.slice(0, 10)
        : getBusinessTodayYmd(),
    );

    setLocalEntrega(venda.localEntrega ?? "");
    setCidade(venda.cidade ?? "");

    setProduto(venda.produto ?? "MELANCIA");
    setQualidade(venda.qualidade ?? "MANCHESTER");

    setMotoristaNome(venda.motoristaNome ?? "");
    setMotoristaTelefone(venda.motoristaTelefone ?? "");
    setTelefone(venda.telefone ?? "");

    setPlaca(venda.placa ? normalizarPlaca(venda.placa) : "");
    setModeloCaminhao(venda.modeloCaminhao ?? "");

    setCompraOrigemId(venda.compraOrigemId ?? null);
    setCompraOrigemNumeroFolha(
      venda.compraOrigemNumeroFolha ?? venda.numeroFolhaOrigemSnapshot ?? null,
    );

    setPesoBruto(apiDecimalToInput(venda.pesoBruto));
    setPesoDesconto(apiDecimalToInput(venda.pesoDesconto));
    setQuantidadeFrutas(
      String(Math.trunc(Number(venda.quantidadeFrutas ?? 0))),
    );

    setPrecoMelanciaInput(
      String(Math.round(Number(venda.precoMelancia ?? 0) * 100)),
    );

    setModalidade(modalidadeOuPadrao(venda.modalidadeVenda));
    setResponsabilidade(isResponsabilidadeFrete(venda.responsabilidadeFrete) ? venda.responsabilidadeFrete : null);
    setCustoTransportadorInput(venda.custoFreteTransportador ? String(Math.round(Number(venda.custoFreteTransportador) * 100)) : "");
    setFreteTotalInput(String(Math.round(Number(venda.freteTotal ?? 0) * 100)));
    setIcmsInput(String(Math.round(Number(venda.icmsOutros ?? 0) * 100)));
    setDescontoInput(String(Math.round(Number(venda.descontoFinanceiro ?? 0) * 100)));
    setVencimento("");


    setObservacoes(venda.observacoes ?? "");

    setComprasOrigemOptions([]);
    setBuscandoComprasOrigem(false);
    setErroBuscaOrigem(null);
  }, [isEditMode, venda]);

  useEffect(() => {
    const unsubscribe = useClienteStore.subscribe((state, previousState) => {
      if (state.clienteSelecionado !== previousState.clienteSelecionado) {
        setConfirmandoSemCliente(false);
      }
    });

    return unsubscribe;
  }, []);

  ////////////////////////////////////////////////////////////
  // HELPERS
  ////////////////////////////////////////////////////////////

  function formatNumberBR(value: string): string {
    if (!value) {
      return "";
    }

    const numeric = Number(value.replace(/\D/g, ""));

    if (Number.isNaN(numeric)) {
      return "";
    }

    return numeric.toLocaleString("pt-BR");
  }

  function formatDecimalBR(value: number): string {
    if (!value || Number.isNaN(value)) {
      return "0,0";
    }

    return value.toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  }

  function formatCurrencyInput(value: string): string {
    if (!value) {
      return "";
    }

    const digits = moneyInputDigits(value);
    if (digits === null) return value;
    const numeric = Number(digits);

    if (Number.isNaN(numeric)) {
      return "";
    }

    return (numeric / 100).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
    });
  }

  function parseNumber(value: string): number {
    return parseOptionalDecimalInput(value);
  }

  function updateCommercialText(setter: (value: string) => void, current: string, next: string, money = false) {
    const oldNumber = money ? parseMoneyInput(current) : parseOptionalDecimalInput(current);
    const nextNumber = money ? parseMoneyInput(next) : parseOptionalDecimalInput(next);
    if (!Object.is(oldNumber, nextNumber)) setConfirmacaoComercial(undefined);
    setter(next);
  }

  function parseCurrency(value: string): number {
    if (!value) {
      return 0;
    }

    return parseMoneyInput(value);
  }

  function formatCurrency(value: number): string {
    return `R$ ${(Number.isFinite(value) ? value : 0).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  function formatPhone(value: string): string {
    const numbers = value.replace(/\D/g, "");

    if (numbers.length <= 10) {
      return numbers.replace(
        /(\d{0,2})(\d{0,4})(\d{0,4})/,
        (_, ddd, parte1, parte2) => {
          let result = "";

          if (ddd) result += `(${ddd}`;
          if (ddd.length === 2) result += ") ";

          result += parte1;

          if (parte2) {
            result += `-${parte2}`;
          }

          return result;
        },
      );
    }

    return numbers.replace(
      /(\d{0,2})(\d{0,5})(\d{0,4})/,
      (_, ddd, parte1, parte2) => {
        let result = "";

        if (ddd) result += `(${ddd}`;
        if (ddd.length === 2) result += ") ";

        result += parte1;

        if (parte2) {
          result += `-${parte2}`;
        }

        return result;
      },
    );
  }
  function normalizarPlaca(value: string): string {
    return value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 7);
  }

  function formatDataCompra(value: string): string {
    return formatOperationalDate(value);
  }

  function limparCompraOrigem() {
    origemIntentRef.current += 1;
    setSelectedOrigin(null); contextOrigin.current = null;
    setCompraOrigemId(null);
    setCompraOrigemNumeroFolha(null);
    setErroBuscaOrigem(null);
  }

  function handleNumeroPedidoChange(value: string) {
    setNumeroPedido(value.replace(/\D/g, ""));
  }

  function handleNumeroRomaneioChange(value: string) {
    setNumeroRomaneio(value.replace(/\D/g, ""));
  }

  async function buscarComprasOrigem(placaBusca: string) {
    const placaNormalizada = normalizarPlaca(placaBusca);

    buscaOrigemRequestRef.current += 1;

    const requestId = buscaOrigemRequestRef.current;

    if (placaNormalizada.length < 3) {
      setComprasOrigemOptions([]);
      setBuscandoComprasOrigem(false);
      setErroBuscaOrigem(null);

      return;
    }

    setBuscandoComprasOrigem(true);
    setErroBuscaOrigem(null);

    try {
      const response = await api.get<ApiResponse<CompraOrigemOption[]>>(
        "/compras/origem",
        {
          params: {
            placa: placaNormalizada,
          },
        },
      );

      if (requestId !== buscaOrigemRequestRef.current) {
        return;
      }

      setComprasOrigemOptions(response.data.data);
    } catch {
      if (requestId !== buscaOrigemRequestRef.current) {
        return;
      }

      setComprasOrigemOptions([]);
      setErroBuscaOrigem("Não foi possível buscar compras para esta placa.");
    } finally {
      if (requestId === buscaOrigemRequestRef.current) {
        setBuscandoComprasOrigem(false);
      }
    }
  }

  /** Aplica a carga escolhida no seletor, reconsultando a disponibilidade no servidor (nao usa a lista em cache). */
  async function escolherCargaOrigem(id: string): Promise<string | null> {
    const intent = ++origemIntentRef.current;
    const data = await getCarga(id);
    if (intent !== origemIntentRef.current) return null;
    if (!data.novaVendaVinculada.permitida) return data.novaVendaVinculada.motivo ?? "Esta carga não permite uma nova venda vinculada.";
    const preenchidoManualmente = Boolean(pesoBruto || quantidadeFrutas || (!compraOrigemId && motoristaNome) || (pesoDesconto && pesoDesconto !== "0"));
    if (preenchidoManualmente && !window.confirm("Importar esta carga vai substituir placa, motorista, telefone, modelo e zerar os pesos e a quantidade de frutas já preenchidos. Continuar?")) return "Importação cancelada. Os dados preenchidos foram mantidos.";
    selecionarCompraOrigem({ ...data.compra, ...data.estoque });
    setCargaPickerOpen(false);
    return null;
  }

  function informarPlacaManualmente() {
    origemIntentRef.current += 1;
    setCargaPickerOpen(false);
    window.setTimeout(() => { placaManualRef.current = true; placaInputRef.current?.focus(); }, 0);
  }

  function selecionarCompraOrigem(compra: CompraOrigemOption) {
    setSelectedOrigin(compra);
    if (parseWeightInput(pesoBruto) !== compra.kgBruto || parseOptionalDecimalInput(pesoDesconto) !== compra.descontoKgCalculado || parseOptionalDecimalInput(quantidadeFrutas) !== compra.quantidadeFrutas) setConfirmacaoComercial(undefined);
    setCompraOrigemId(compra.id);

    setNumeroVendaManual(false);

    setCompraOrigemNumeroFolha(compra.numeroFolha ?? null);

    setPlaca(normalizarPlaca(compra.placa));

    setModeloCaminhao(compra.modeloCaminhao);

    setMotoristaNome(compra.motoristaNome ?? "");

    setMotoristaTelefone(formatPhone(compra.motoristaTelefone ?? ""));

    setPesoBruto("");

    setPesoDesconto("0");

    setQuantidadeFrutas("");

    setErroBuscaOrigem(null);

    setComprasOrigemOptions([]);
  }

  useEffect(() => {
    if (isEditMode) {
      return;
    }

    const placaNormalizada = normalizarPlaca(placa);

    if (compraOrigemId) {
      return;
    }

    const timeout = window.setTimeout(() => {
      void buscarComprasOrigem(placaNormalizada);
    }, 300);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [placa, compraOrigemId, isEditMode]);

  ////////////////////////////////////////////////////////////
  // PARSED
  ////////////////////////////////////////////////////////////

  useEffect(() => {
    if (isEditMode) return;
    const id = new URLSearchParams(window.location.search).get('carga');
    if (!id) return;
    contextOrigin.current = id;
    let cancelled = false;
    void Promise.resolve().then(() => { if (cancelled) return null; setOriginLoading(true); return getCarga(id); }).then(data => { if (cancelled || !data) return; if (!data.novaVendaVinculada.permitida) { setErroBuscaOrigem('Esta carga não permite uma nova venda vinculada. Reconsulte sua disponibilidade.'); return; } selecionarCompraOrigem({ ...data.compra, ...data.estoque }); }).catch((e: unknown) => { if (!cancelled) setErroBuscaOrigem(operationalMessage(e)); }).finally(() => { if (!cancelled) setOriginLoading(false); });
    return () => { cancelled = true; };
  }, [isEditMode]);

  const pesoBrutoNumber = useMemo(() => parseWeightInput(pesoBruto), [pesoBruto]);

  const pesoDescontoNumber = useMemo(
    () => parseWeightInput(pesoDesconto, true),
    [pesoDesconto],
  );

  const quantidadeFrutasNumber = useMemo(
    () => parseIntegerInput(quantidadeFrutas, true),
    [quantidadeFrutas],
  );

  const precoMelancia = useMemo(
    () => parseCurrency(precoMelanciaInput),
    [precoMelanciaInput],
  );

  const freteTotal = useMemo(
    () => parseCurrency(freteTotalInput),
    [freteTotalInput],
  );

  const icms = useMemo(() => parseCurrency(icmsInput), [icmsInput]);
  const icmsAlterado = Boolean(isEditMode && venda && icms !== Number(venda.icmsOutros ?? 0));
  // Venda antiga só passa a descontar o ICMS se o valor for informado de novo.
  const icmsDescontado = !isEditMode || venda?.icmsNoCalculo || icmsAlterado ? icms : 0;

  const custoTransportador = useMemo(() => parseCurrency(custoTransportadorInput), [custoTransportadorInput]);
  /** Vendas novas e as já gravadas na regra 06IJ.14: só Colocado ou + Frete. */
  const regraAtual = !isEditMode || venda?.regraFrete === REGRA_FRETE_ATUAL;
  const freteEfetivo = responsabilidade === "SEM_FRETE" ? 0 : freteTotal;
  const conversaoFrete = Boolean(isEditMode && venda && responsabilidade !== (isResponsabilidadeFrete(venda.responsabilidadeFrete) ? venda.responsabilidadeFrete : null));
  const modalidadeAlterada = Boolean(isEditMode && venda && (modalidade !== modalidadeOuPadrao(venda.modalidadeVenda) || conversaoFrete));
  const baseComercialAlterada = Boolean(isEditMode && venda && (
    icmsAlterado || modalidadeAlterada ||
    pesoBrutoNumber !== Number(venda.pesoBruto) || pesoDescontoNumber !== Number(venda.pesoDesconto ?? 0) ||
    precoMelancia !== Number(venda.precoMelancia) || freteEfetivo !== Number(venda.freteTotal ?? 0) ||
    quantidadeFrutasNumber !== Number(venda.quantidadeFrutas ?? 0)
  ));

  ////////////////////////////////////////////////////////////
  // PESO LÍQUIDO
  ////////////////////////////////////////////////////////////

  const pesoLiquido = useMemo(() => {
    const calculado = pesoBrutoNumber - pesoDescontoNumber;

    if (calculado <= 0) {
      return 0;
    }

    return calculado;
  }, [pesoBrutoNumber, pesoDescontoNumber]);

  ////////////////////////////////////////////////////////////
  // MÉDIA
  ////////////////////////////////////////////////////////////

  const mediaFruta = useMemo(() => {
    if (!pesoBrutoNumber || !quantidadeFrutasNumber) {
      return 0;
    }

    return Number((pesoBrutoNumber / quantidadeFrutasNumber).toFixed(1));
  }, [pesoBrutoNumber, quantidadeFrutasNumber]);

  ////////////////////////////////////////////////////////////
  // VALOR MELANCIA
  ////////////////////////////////////////////////////////////

  const valorMelancia = useMemo(() => {
    if (confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR) return parseCurrency(valorNegociadoInput);
    if (isEditMode && venda && (confirmacaoComercial === ConfirmacaoComercial.MANTER ||
      (!baseComercialAlterada && confirmacaoComercial === undefined))) return Number(venda.valorMelancia ?? 0);
    if (!pesoLiquido || !precoMelancia) {
      return 0;
    }

    return previewMoneyProduct(pesoLiquido, precoMelancia);
  }, [pesoLiquido, precoMelancia, confirmacaoComercial, valorNegociadoInput, isEditMode, venda, baseComercialAlterada]);

  ////////////////////////////////////////////////////////////
  // TOTAL FINAL
  ////////////////////////////////////////////////////////////

  const descontoAnterior = Number(venda?.descontoFinanceiro ?? 0);
  const desconto = parseCurrency(descontoInput);
  /** Total antes do desconto financeiro: o que os cálculos comerciais (ou o valor negociado) produzem. */
  const valorComercial = useMemo(() => {
    if (isEditMode && venda && !baseComercialAlterada && confirmacaoComercial === undefined) return Number(venda.valorTotal) + Number(venda.descontoFinanceiro ?? 0);
    const calculado = responsabilidade ? previewTotalComResponsabilidade(responsabilidade, valorMelancia, freteEfetivo, icmsDescontado) : regraAtual ? composicaoRegraAtual(modalidade, valorMelancia, freteTotal, icmsDescontado).devido : previewTotalVenda(modalidade, valorMelancia, freteTotal, icmsDescontado);

    if (calculado <= 0) {
      return 0;
    }

    return calculado;
  }, [regraAtual, modalidade, responsabilidade, freteEfetivo, valorMelancia, freteTotal, icmsDescontado, isEditMode, venda, baseComercialAlterada, confirmacaoComercial]);
  const erroDesconto = valorComercial > 0 && descontoInvalido(valorComercial, desconto);
  const valorTotal = erroDesconto ? 0 : valorComDesconto(valorComercial, desconto);

  ////////////////////////////////////////////////////////////
  // ESTOQUE
  ////////////////////////////////////////////////////////////



  ////////////////////////////////////////////////////////////
  // STATUS VISUAL
  ////////////////////////////////////////////////////////////

  const hasValue = valorTotal > 0;

  const vendaVinculada = Boolean(compraOrigemId);

  const numeroOperacionalManual = numeroVendaManual;

  const numerosOperacionaisValidos =
    !numeroOperacionalManual ||
    (numeroPedido.length > 0 && numeroRomaneio.length > 0);

  const podeRegistrarSemCliente =
    !isEditMode &&
    !cliente &&
    !saving &&
    Boolean(
      pesoBrutoNumber &&
      precoMelancia &&
      quantidadeFrutasNumber &&
      valorTotal &&
      numerosOperacionaisValidos,
    );

  const erroClienteObrigatorio = !cliente && error === "Selecione um cliente";

  ////////////////////////////////////////////////////////////
  // AUTO PREENCHIMENTO OPERACIONAL
  ////////////////////////////////////////////////////////////

  const cidadePreenchida = useMemo(
    () => cidade || cliente?.cidade || "",
    [cidade, cliente?.cidade],
  );

  const telefonePreenchido = useMemo(
    () => telefone || cliente?.telefone || "",
    [telefone, cliente?.telefone],
  );

  const localEntregaPreenchido = useMemo(
    () =>
      localEntrega ||
      [cliente?.endereco, cliente?.bairro].filter(Boolean).join(" • "),
    [localEntrega, cliente?.endereco, cliente?.bairro],
  );

  ////////////////////////////////////////////////////////////
  // SUBMIT
  ////////////////////////////////////////////////////////////

  async function handleSubmit(mode: VendaSubmitMode) {
    if (submissionRef.current || creating || updating) return;
    if ((baseComercialAlterada || negotiating) && confirmacaoComercial === undefined) {
      setError("Selecione a confirmação comercial para os dados-base alterados.");
      return;
    }
    if (modalidadeAlterada && confirmacaoComercial !== ConfirmacaoComercial.RECALCULAR && confirmacaoComercial !== ConfirmacaoComercial.NEGOCIAR) {
      setError("Mudar a modalidade ou a regra de frete altera o total da venda: confirme com Recalcular ou Negociar.");
      return;
    }
    if (regraAtual && modalidade === "VENDA_COLOCADA" && freteTotal > 0 && freteTotal >= valorMelancia) {
      setError("No Colocado o frete já está dentro do preço: ele precisa ser menor que o valor da venda.");
      return;
    }
    if (responsabilidade && responsabilidade !== "SEM_FRETE" && freteTotal <= 0) {
      setError("Informe o valor do frete ou escolha \"Sem frete\".");
      return;
    }
    if (!Number.isFinite(pesoBrutoNumber) || !Number.isFinite(pesoDescontoNumber) ||
      (quantidadeFrutasNumber !== 0 && !Number.isInteger(quantidadeFrutasNumber))) {
      setError("Confira os pesos e a quantidade inteira de frutas.");
      return;
    }
    //////////////////////////////////////////////////////////
    // RESET
    //////////////////////////////////////////////////////////

    setError(null);

    setSuccess(false);

    setSuccessClientePendente(false);

    setRomaneioSalvo(null);

    //////////////////////////////////////////////////////////
    // CLIENTE
    //////////////////////////////////////////////////////////

    if (mode === "SEM_CLIENTE" && cliente) {
      setConfirmandoSemCliente(false);

      setError("Utilize Finalizar venda para registrar uma venda com cliente");

      return;
    }

    if (mode === "NORMAL" && !cliente) {
      setError("Selecione um cliente");

      return;
    }

    //////////////////////////////////////////////////////////
    // PESO
    //////////////////////////////////////////////////////////

    if (!pesoBrutoNumber || pesoBrutoNumber <= 0) {
      setError("Informe o peso bruto");

      return;
    }

    //////////////////////////////////////////////////////////
    // FRUTAS
    //////////////////////////////////////////////////////////

    if ((!isEditMode && !quantidadeFrutasNumber) || quantidadeFrutasNumber < 0) {
      setError("Informe a quantidade de frutas");

      return;
    }

    //////////////////////////////////////////////////////////
    // PREÇO
    //////////////////////////////////////////////////////////

    if (!precoMelancia || precoMelancia <= 0) {
      setError("Informe o preço da melancia");

      return;
    }

    //////////////////////////////////////////////////////////
    // TOTAL
    //////////////////////////////////////////////////////////

    if (erroDesconto) {
      setError(MENSAGEM_DESCONTO_INVALIDO);

      return;
    }

    if (!valorTotal || valorTotal <= 0) {
      setError("Valor total inválido");

      return;
    }

    if (numeroOperacionalManual && !numeroPedido) {
      setError("Informe o número do pedido");

      return;
    }

    if (numeroOperacionalManual && !numeroRomaneio) {
      setError("Informe o número do romaneio");

      return;
    }

    if (!isEditMode && (originLoading || (contextOrigin.current && !compraOrigemId))) { setError('Confira a carga de origem antes de registrar a venda.'); return; }
    submissionRef.current = true;
    setSubmitting(true);
    onSavingChange?.(true);
    try {
      ////////////////////////////////////////////////////////
      // CREATE
      ////////////////////////////////////////////////////////

      const numeroPedidoPayload = numeroOperacionalManual
        ? numeroPedido
        : undefined;

      const numeroRomaneioPayload = numeroOperacionalManual
        ? numeroRomaneio
        : undefined;

      const payload: CreateVendaPayload = {
        confirmacaoComercial,
        //////////////////////////////////////////////////////
        // CLIENTE
        //////////////////////////////////////////////////////

        ...(cliente ? { clienteId: cliente.id } : {}),

        compraOrigemId: compraOrigemId ?? undefined,

        //////////////////////////////////////////////////////
        // IDENTIFICAÇÃO
        //////////////////////////////////////////////////////

        numeroPedido: numeroPedidoPayload,

        numeroRomaneio: numeroRomaneioPayload,

        dataVenda,

        //////////////////////////////////////////////////////
        // ENTREGA
        //////////////////////////////////////////////////////

        localEntrega: localEntregaPreenchido,

        cidade: cidadePreenchida,

        //////////////////////////////////////////////////////
        // PRODUTO
        //////////////////////////////////////////////////////

        produto,

        qualidade,

        //////////////////////////////////////////////////////
        // TRANSPORTE
        //////////////////////////////////////////////////////

        placa: placa.trim() || undefined,

        modeloCaminhao: modeloCaminhao || undefined,

        motoristaNome,

        motoristaTelefone,

        telefone: telefonePreenchido,

        //////////////////////////////////////////////////////
        // PESAGEM
        //////////////////////////////////////////////////////

        pesoBruto: pesoBrutoNumber,

        pesoDesconto: pesoDescontoNumber,

        quantidadeFrutas: quantidadeFrutasNumber > 0 ? quantidadeFrutasNumber : undefined,

        //////////////////////////////////////////////////////
        // ESTOQUE
        //////////////////////////////////////////////////////



        //////////////////////////////////////////////////////
        // FINANCEIRO
        //////////////////////////////////////////////////////

        precoMelancia,

        ...(confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR ? { valorMelancia } : {}),

        freteTotal: freteEfetivo,

        ...(responsabilidade
          ? { responsabilidadeFrete: responsabilidade, ...(responsabilidade === "EMPRESA_COBRA_DO_CLIENTE" && custoTransportador > 0 ? { custoFreteTransportador: custoTransportador } : {}) }
          : !isEditMode || modalidadeAlterada ? { modalidadeVenda: modalidade } : {}),

        ...(isEditMode ? (icmsAlterado ? { icmsOutros: icms } : {}) : icms > 0 ? { icmsOutros: icms } : {}),
        ...(vencimento ? { vencimento } : {}),
        ...((isEditMode ? desconto !== descontoAnterior : desconto > 0) ? { descontoFinanceiro: desconto } : {}),

        //////////////////////////////////////////////////////
        // STATUS
        //////////////////////////////////////////////////////


        //////////////////////////////////////////////////////
        // OBS
        //////////////////////////////////////////////////////

        observacoes,
      };

      const vendaSalva = isEditMode
        ? await updateVenda({
            id: venda.id,
            payload: { ...payload, versaoEsperada: version, motivoAlteracao: motivoAlteracao.trim() || undefined, ...(pagoNaVenda > 0 && confirmaPagamentos ? { confirmarComPagamentos: true, ...((payload.clienteId ?? "") !== (baseVendaRef.current?.clienteId ?? venda.clienteId ?? "") ? { confirmarTitularidade: true } : {}) } : {}) },
          })
        : await createVenda(payload);

      if (isEditMode) {
        setSuccess(true);
        setSuccessClientePendente(false);
        onSuccess?.(vendaSalva);
        return;
      }

      ////////////////////////////////////////////////////////
      // RESET
      ////////////////////////////////////////////////////////
      resetDraftTracking();
      goToStep(1);


      setNumeroPedido("");
      setConfirmacaoComercial(undefined);
      setValorNegociadoInput("");

      setNumeroRomaneio("");

      setNumeroVendaManual(false);

      setLocalEntrega("");

      setCidade("");

      setProduto("MELANCIA");

      setQualidade("MANCHESTER");

      setMotoristaNome("");

      setMotoristaTelefone("");

      setTelefone("");

      setPlaca("");

      setModeloCaminhao("");

      setPesoBruto("");

      setPesoDesconto("");

      setQuantidadeFrutas("");

      setPrecoMelanciaInput("");

      setFreteTotalInput("");
      setResponsabilidade(null);
      setCustoTransportadorInput("");
      setIcmsInput("");
      setDescontoInput("");
      setVencimento("");

      setObservacoes("");


      setCompraOrigemId(null);

      setCompraOrigemNumeroFolha(null);

      setComprasOrigemOptions([]);

      setErroBuscaOrigem(null);

      buscaOrigemRequestRef.current += 1;

      ////////////////////////////////////////////////////////
      // SUCCESS
      ////////////////////////////////////////////////////////

      setSuccess(true);

      setSuccessClientePendente(mode === "SEM_CLIENTE");

      setConfirmandoSemCliente(false);

      if (mode === "NORMAL" && cliente && vendaSalva.clienteId) {
        setRomaneioSalvo({
          documentUrl: `/romaneios/venda/${vendaSalva.id}/pdf`,
          filename: `romaneio-${vendaSalva.id}.pdf`,
          title: `Romaneio de venda ${vendaSalva.numeroRomaneio ?? vendaSalva.id}`,
          destinatarioNome: cliente.nome,
          destinatarioTelefone: vendaSalva.telefone?.trim() || cliente.telefone,
          contexto: "VENDA",
        });
      }
    } catch (err) {
 if(isEditMode&&(isVersionConflict(err)||isResultUncertain(err)))setConflict(true);
 setError(operationalMessage(err));
 } finally {
      submissionRef.current = false;
      setSubmitting(false);
      onSavingChange?.(false);
    }
  }


  ////////////////////////////////////////////////////////////
  // REVISÃO (somente exibição do que será enviado; sem cálculo novo)
  ////////////////////////////////////////////////////////////

  const rotuloConfirmacao =
    confirmacaoComercial === ConfirmacaoComercial.MANTER
      ? "Manter valor"
      : confirmacaoComercial === ConfirmacaoComercial.RECALCULAR
        ? "Recalcular"
        : confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR
          ? "Valor negociado"
          : "Cálculo padrão";

  const numerosRevisao = numeroOperacionalManual
    ? [numeroPedido, numeroRomaneio].filter(Boolean).join(" · ") || "Informar manualmente"
    : isEditMode
      ? "Mantidos (sem alteração)"
      : "Automático";

  const revisaoVenda = [
    { label: "Cliente", value: cliente?.nome ?? "Sem cliente selecionado" },
    { label: "Data", value: dataVenda ? dataVenda.split("-").reverse().join("/") : "—" },
    { label: "Pedido / romaneio", value: numerosRevisao },
    { label: "Compra de origem", value: compraOrigemNumeroFolha ? `Folha ${compraOrigemNumeroFolha}` : compraOrigemId ? "Vinculada" : "Sem vínculo" },
    { label: "Motorista", value: motoristaNome || "—" },
    { label: "Tel. motorista", value: motoristaTelefone || "—" },
    { label: "Placa", value: placa || "—" },
    { label: "Modelo", value: modeloCaminhao || "—" },
    { label: "Produto", value: produto || "—" },
    { label: "Qualidade", value: qualidade || "—" },
    { label: "Cidade", value: cidadePreenchida || "—" },
    { label: "Local de entrega", value: localEntregaPreenchido || "—" },
    { label: "Tel. cliente", value: telefonePreenchido || "—" },
    { label: "Peso bruto", value: formatKgDisplay(pesoBrutoNumber) },
    { label: "Peso desconto", value: formatKgDisplay(pesoDescontoNumber) },
    { label: "Peso líquido", value: formatKgDisplay(pesoLiquido) },
    { label: "Frutas", value: quantidadeFrutasNumber > 0 ? quantidadeFrutasNumber.toLocaleString("pt-BR") : "—" },
    { label: "Preço da melancia (kg)", value: formatCurrency(precoMelancia) },
    { label: "Confirmação comercial", value: rotuloConfirmacao },
    { label: confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR ? "Valor negociado (antes do desconto)" : "Valor da mercadoria", value: formatCurrency(valorMelancia) },
    ...(regraAtual ? [
      { label: "Modalidade", value: modalidade === "VENDA_MAIS_FRETE" ? "+ Frete" : "Colocado" },
      { label: desconto > 0 ? "Valor da venda com desconto" : "Valor da venda", value: formatCurrency(valorComDesconto(composicaoRegraAtual(modalidade, valorMelancia, freteTotal, icmsDescontado).valorVenda, desconto)) },
      { label: "Frete", value: formatCurrency(freteTotal) },
      { label: "Valor a receber", value: formatCurrency(valorTotal) },
    ] : responsabilidade ? [
      { label: "Frete", value: rotuloResponsabilidade(responsabilidade) },
      ...(responsabilidade === "SEM_FRETE" ? [] : [{ label: responsabilidade === "EMPRESA_COBRA_DO_CLIENTE" ? "Frete cobrado (somado)" : "Valor do frete", value: formatCurrency(freteEfetivo) }]),
      ...(custoPrevistoDaEmpresa(responsabilidade, freteEfetivo, custoTransportador) > 0 ? [{ label: "Custo previsto da HMN", value: formatCurrency(custoPrevistoDaEmpresa(responsabilidade, freteEfetivo, custoTransportador)) }] : []),
    ] : [
      { label: "Modalidade", value: modalidade === "VENDA_MAIS_FRETE" ? "+ Frete" : "Colocado" },
      { label: modalidade === "VENDA_MAIS_FRETE" ? "Frete (somado)" : "Frete (descontado)", value: formatCurrency(freteTotal) },
    ]),
    { label: "Adiantamento", value: formatCurrency(icms) },
    { label: "Vencimento", value: vencimento ? vencimento.split("-").reverse().join("/") : "—" },
    ...(desconto > 0 ? [{ label: "Desconto (R$)", value: formatCurrency(desconto) }] : []),
    { label: "Observações", value: observacoes || "—" },
    { label: "Total", value: formatCurrency(valorTotal), strong: true },
  ];

  // Mesmas condições que já desabilitam "Finalizar venda".
  const pendenciasVenda = [
    { falta: !cliente, label: "Cliente", step: 1 },
    { falta: !numerosOperacionaisValidos, label: "Pedido e romaneio", step: 2 },
    { falta: !pesoBrutoNumber, label: "Peso bruto", step: 3 },
    { falta: !isEditMode && !quantidadeFrutasNumber, label: "Quantidade de frutas", step: 3 },
    { falta: !precoMelancia, label: "Preço da melancia", step: 4 },
    { falta: Boolean(precoMelancia) && Boolean(pesoBrutoNumber) && !valorTotal, label: "Total acima de zero", step: 4 },
  ].filter((item) => item.falta);

  return (
    <motion.div
      id={formRootId}
      data-wizard="venda"
      data-form-step={formStep} data-draft-selection={cliente?.id??""} data-draft-partner={cliente?.nome??""}
      initial={{
        opacity: 0,
        y: 18,
        scale: 0.992,
      }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
      }}
      transition={{
        duration: 0.32,
      }}
      className="
        group
        @container
        scroll-mt-[calc(var(--app-header-h)+12px)]
        relative
        overflow-clip

        rounded-[18px]
        sm:rounded-[20px]

        border
        border-[color:var(--border-strong)]

        bg-[linear-gradient(180deg,rgba(255,255,255,0.76),rgba(248,250,252,0.60))]

        backdrop-blur-none
        sm:backdrop-blur-xl

        shadow-[0_12px_36px_rgba(15,23,42,0.06)]
        sm:shadow-[0_24px_80px_rgba(15,23,42,0.08)]

        sm:hover:border-black/25

        sm:hover:shadow-[0_34px_100px_rgba(15,23,42,0.12)]

        transition-all
        duration-300

        p-3
        sm:p-4
        xl:p-4

        space-y-4
      "
    >
      <div className="relative z-10 space-y-3">
        
        {pesoBruto.trim() && !Number.isFinite(pesoBrutoNumber) && <p role="alert" className="text-sm text-red-700">Peso inválido. Exemplo: 1.000,75 kg.</p>}
        {!isEditMode && <PendingCreation resource="/vendas" />}
        {originLoading && <p role="status" className="text-sm text-emerald-800">Conferindo carga e disponibilidade…</p>}
        {selectedOrigin && <div className="my-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950"><p className="font-semibold">Origem: folha {selectedOrigin.numeroFolha ?? 'sem número'} · {selectedOrigin.placa}</p><p className="mt-1 break-words text-xs">Saldo nominal: {formatWeightBR(selectedOrigin.saldoNominalExatoKg ?? '0')} kg · Estoque global: {formatWeightBR(selectedOrigin.estoqueGlobalDisponivelExatoKg ?? '0')} kg · Máximo consultado: {formatWeightBR(selectedOrigin.disponibilidadeMaximaExataKg ?? '0')} kg</p><p className="mt-1 text-xs">Informe o peso desta venda parcial. O saldo consultado não é uma reserva.</p></div>}
        {conflict && venda && <OperationReview resource={`/vendas/${venda.id}`} onReviewed={(reviewed) => { setVersion(reviewed); setConflict(false); setConfirmacaoComercial(undefined); void reconciliarComRegistroAtual(); }} />}
        <ConflitoCampos<CamposVenda> conflitos={conflitosVenda} rotulos={ROTULOS_VENDA} formatar={(campo, valor) => campo === "clienteId" ? (clientesAtuaisRef.current.find((c) => c.id === valor)?.nome ?? "Sem cliente") : formatarConflito(campo, valor, ["precoMelanciaInput", "freteTotalInput", "icmsInput"])}
          onResolver={(campo, escolha) => { if (escolha === "servidor" && atualVendaRef.current) { aplicarCampo(campo, atualVendaRef.current[campo]); setConfirmacaoComercial(undefined); } setConflitosVenda((lista) => lista.filter((c) => c.campo !== campo)); }} />
      </div>
      {/* ================================================= */}
      {/* CAMADA VISUAL */}
      {/* ================================================= */}

      <div className="absolute inset-0 pointer-events-none">
        {/* ================================================= */}
        {/* GLOW OPERACIONAL */}
        {/* ================================================= */}

        <div
          className={`
            hidden sm:block
            absolute inset-0

            opacity-40

            transition-all
            duration-500

            ${
              hasValue
                ? `
                  bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.14),transparent_55%)]
                `
                : `
                  bg-[radial-gradient(circle_at_85%_12%,rgba(4,120,87,0.08),transparent_55%)]
                `
            }
          `}
        />

        {/* ================================================= */}
        {/* LIGHT LAYER */}
        {/* ================================================= */}

        <div
          className="
            hidden sm:block
            absolute
            inset-0

            bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]

            opacity-60
          "
        />

        {/* ================================================= */}
        {/* TOP LINE */}
        {/* ================================================= */}

        <div
          className="
            absolute
            inset-x-0
            top-0
            h-[1px]

            bg-gradient-to-r
            from-transparent
            via-white/30
            to-transparent
          "
        />

        {/* ================================================= */}
        {/* DEPTH SHADOW */}
        {/* ================================================= */}

        <div
          className="
            hidden sm:block
            absolute
            inset-0

            bg-[linear-gradient(to_bottom,transparent,rgba(15,23,42,0.03))]
          "
        />
      </div>

      {/* ================================================= */}
      {/* HEADER */}
      {/* ================================================= */}

      <div
        className="
          relative
          z-10

          flex
          flex-col
          xl:flex-row

          xl:items-center
          justify-between

          gap-3
        "
      >
        {/* ============================================= */}
        {/* ESQUERDA */}
        {/* ============================================= */}

        <div className="min-w-0 space-y-2">
          {/* TOP BAR */}
          <div className="flex items-center gap-2">
            {/* INDICADOR */}
            <div className="relative">
              <div
                className="
                  w-[4px]
                  h-4

                  rounded-full

                  bg-emerald-500
                "
              />

              <div
                className="
                  absolute
                  inset-0

                  rounded-full

                  bg-emerald-500/60

                  hidden sm:block
                  blur-[6px]
                "
              />
            </div>

            {/* LABELS */}
            
          </div>

          {/* TITLE */}
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h2
                className="
                  text-[24px]

                  sm:text-[22px]

                  xl:text-[22px]

                  leading-none

                  font-semibold

                  tracking-[-0.04em]

                  text-[color:var(--foreground)]
                "
              >
                {isEditMode ? "Editar venda" : "Nova venda"}
              </h2>

              {/* BADGE */}
              
            </div>
          </div>
        </div>

        {/* ============================================= */}
        {/* STATUS */}
        {/* ============================================= */}

        
      </div>
      {/* ETAPAS (mobile/tablet) */}
      <div id={`${formRootId}-etapas`} className="relative z-10 scroll-mt-[calc(var(--app-header-h)+12px)]">
        <FormStepper always steps={VENDA_STEPS} current={formStep} onChange={goToStep} idPrefix={formRootId} />
      </div>

      {/* ================================================= */}
      {/* CLIENTE */}
      {/* ================================================= */}

      <div data-step="1"
        className="
          relative
          z-20

          space-y-1
        "
      >
        {/* ============================================= */}
        {/* HEADER */}
        {/* ============================================= */}

        <div
          className="
            flex
            items-center
            justify-between

            gap-2
          "
        >
          {/* ========================================= */}
          {/* TITLE */}
          {/* ========================================= */}

          <div className="flex items-center gap-2">
            {/* INDICADOR */}
            <div className="relative">
              <div
                className="
                  w-[6px]
                  h-[6px]

                  rounded-full

                  bg-[color:var(--brand)]
                "
              />

              <div
                className="
                  absolute
                  inset-0

                  rounded-full

                  bg-[color:var(--brand)]

                  hidden sm:block
                  blur-[4px]
                  opacity-50
                "
              />
            </div>

            {/* LABEL */}
            <span
              className="
                text-[10.5px]

                uppercase

                tracking-[0.12em]

                text-[color:var(--muted-soft)]
              "
            >
              cliente da venda
            </span>
          </div>

          {/* ========================================= */}
          {/* STATUS */}
          {/* ========================================= */}

          {cliente && (
            <div
              className="
                relative
                overflow-hidden

                flex
                items-center
                gap-1.5

                h-[24px]

                px-2.5

                rounded-full

                border
                border-emerald-300/20

                bg-[linear-gradient(180deg,rgba(16,185,129,0.12),rgba(16,185,129,0.06))]

                backdrop-blur-none
                sm:backdrop-blur-xl

                shadow-[0_4px_12px_rgba(16,185,129,0.08)]
                sm:shadow-[0_8px_20px_rgba(16,185,129,0.10)]
              "
            >
              {/* GLOW */}
              <div
                className="
                  hidden sm:block
                  absolute
                  inset-0

                  bg-[radial-gradient(circle_at_80%_10%,rgba(16,185,129,0.12),transparent_60%)]
                "
              />

              {/* DOT */}
              <div className="relative z-10">
                <div
                  className="
                    w-[6px]
                    h-[6px]

                    rounded-full

                    bg-emerald-500
                  "
                />

                <div
                  className="
                    absolute
                    inset-0

                    rounded-full

                    bg-emerald-500

                    sm:animate-ping

                    opacity-40
                  "
                />
              </div>

              {/* TEXT */}
              <span
                className="
                  relative
                  z-10

                  text-[10.5px]
                  font-medium

                  tracking-[0.10em]

                  uppercase

                  text-emerald-600
                "
              >
                conectado
              </span>
            </div>
          )}
        </div>

        {/* ============================================= */}
        {/* CONTAINER */}
        {/* ============================================= */}

        <div
          className={`
    group
    relative

    overflow-visible

    rounded-[16px]

    border

    bg-white

    px-2.5
    py-1

    transition-all
    duration-200

    ${
      erroClienteObrigatorio
        ? `
          border-red-300/50

          shadow-[0_10px_24px_rgba(239,68,68,0.10)]
        `
        : `
          border-slate-200/70

          shadow-[0_6px_20px_rgba(15,23,42,0.04)]
        `
    }

    sm:hover:border-slate-300

    sm:hover:shadow-[0_12px_28px_rgba(15,23,42,0.06)]

    focus-within:border-[color:var(--brand)]/40

    focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.14)]
  `}
        >
          {/* ================================================= */}
          {/* FX */}
          {/* ================================================= */}

          <div
            className="
              absolute
              inset-0

              pointer-events-none
            "
          >
            {/* GLOW */}
            <div
              className="
                hidden sm:block
                absolute
                inset-0

                opacity-40

                transition-all
                duration-500
              "
            >
              <div
                className={`
                  absolute
                  inset-0

                  ${
                    cliente
                      ? `
                        bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                      `
                      : `
                        bg-[radial-gradient(circle_at_85%_12%,rgba(4,120,87,0.10),transparent_58%)]
                      `
                  }
                `}
              />
            </div>
          </div>
          {/* ============================================= */}
          {/* SELECT */}
          {/* ============================================= */}

          <div className="relative z-10">
            <ClienteSelect preservarId={isEditMode ? (venda?.clienteId ?? undefined) : undefined} />
          </div>
        </div>

        {/* ================= ERRO ================= */}
        {erroClienteObrigatorio && (
          <div
            className="
              flex items-center gap-2

              px-2.5 py-2

              rounded-[12px]

              border border-red-200

              bg-red-50

              text-[12px]
              md:text-[11px]

              text-red-600

              shadow-[0_6px_18px_rgba(239,68,68,0.08)]
            "
          >
            <span className="w-[5px] h-[5px] rounded-full bg-red-500" />

            <span>Selecione um cliente para continuar</span>
          </div>
        )}
      </div>
      {/* ================================================= */}
      {/* GRID OPERACIONAL */}
      {/* ================================================= */}

      <div
        className="
          relative
          z-10

          grid

          grid-cols-1
          @3xl:grid-cols-2
          @5xl:grid-cols-12

          gap-2
          xl:gap-3

          items-start
        "
      >
        {/* ================================================= */}
        {/* DADOS DA VENDA */}
        {/* ================================================= */}

        <div data-step="2 3"
          className="
            col-span-1
            @3xl:col-span-2
            @5xl:col-span-8

            relative
            overflow-hidden

            min-h-auto
            xl:min-h-[340px]

            rounded-[16px]

            border
            border-[color:var(--border-strong)]

            bg-[linear-gradient(180deg,rgba(255,255,255,0.74),rgba(248,250,252,0.56))]

            backdrop-blur-none
            sm:backdrop-blur-xl

            p-2
            xl:p-3

            shadow-[0_3px_10px_rgba(15,23,42,0.04)]
            sm:shadow-[0_6px_20px_rgba(15,23,42,0.05)]

            transition-all
            duration-300

            sm:hover:border-black/25

            sm:hover:shadow-[0_16px_40px_rgba(15,23,42,0.08)]
          "
        >
          {/* ================================================= */}
          {/* FX */}
          {/* ================================================= */}

          <div className="absolute inset-0 pointer-events-none">
            {/* GLOW */}
            <div
              className="
                absolute
                inset-0

                hidden
                sm:block

                opacity-40
                
                transition-all
                duration-700

                bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.08),transparent_58%)]
              "
            />

            {/* LIGHT */}
            <div
              className="
                absolute
                inset-0

                hidden
                sm:block

                bg-[linear-gradient(180deg,rgba(255,255,255,0.08),transparent_35%)]
              "
            />

            {/* TOP LINE */}
            <div
              className="
                absolute
                inset-x-0
                top-0
                h-[1px]

                bg-gradient-to-r
                from-transparent
                via-white/30
                to-transparent
              "
            />
          </div>

          {/* ================================================= */}
          {/* HEADER */}
          {/* ================================================= */}

          <div
            className="
              relative
              z-10

              flex
              flex-col
              sm:flex-row

              sm:items-center
              justify-between

              gap-2

              mb-2.5
            "
          >
            {/* ============================================= */}
            {/* LEFT */}
            {/* ============================================= */}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <div
                    className="
                      w-[4px]
                      h-[4px]

                      rounded-full

                      bg-emerald-500
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-0

                      hidden
                      sm:block

                      rounded-full

                      bg-emerald-500/60

                      blur-[4px]
                    "
                  />
                </div>

                <p
                  className="
                    text-[11px]

                    uppercase

                    tracking-[0.18em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  dados operacionais
                </p>
              </div>

              <h3
                className="
                  mt-3

                  text-[18px]
                  xl:text-[20px]

                  font-semibold

                  tracking-[-0.04em]

                  text-[color:var(--foreground)]
                "
              >
                Fechamento da venda
              </h3>
            </div>

          </div>

          <div
            className="
              grid

              grid-cols-1
              @@4xl:grid-cols-2
              @3xl:grid-cols-4
              @5xl:grid-cols-12

              gap-1.5
              xl:gap-2
            "
          >
            {/* DATA */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-0.5">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Data
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[46px]
                  xl:h-[40px]

                  rounded-[16px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-none
                  sm:backdrop-blur-xl

                  transition-all
                  duration-300

                  sm:hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_2px_rgba(4,120,87,0.08)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      hidden
                      sm:block

                      opacity-0
                      sm:group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="date"
                  aria-label="Data da venda"
                  value={dataVenda}
                  onChange={(e) => setDataVenda(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full
                    min-w-0
                    max-w-full

                    appearance-none
                    [-webkit-appearance:none]

                    bg-transparent

                    px-3

                    text-[16px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* MODELO CAMINHÃO */}
            <div data-step="2" className="col-span-1 @5xl:col-span-12 space-y-1">
              <span className="text-[10px] uppercase tracking-[0.16em] text-[color:var(--muted-soft)]">Modelo do veículo</span>
              <div role="radiogroup" aria-label="Modelo do caminhão" className="grid grid-cols-3 gap-1 rounded-xl bg-[color:var(--surface-200)] p-1">
                {(["TRUCK", "BITRUCK", "CARRETA"] as const).map((modelo) => (
                  <button
                    key={modelo}
                    type="button"
                    role="radio"
                    aria-checked={modeloCaminhao === modelo}
                    onClick={() => setModeloCaminhao(modelo)}
                    className={`min-h-11 min-w-0 rounded-lg px-1 text-[13px] font-semibold tracking-tight transition ${modeloCaminhao === modelo ? "bg-white text-[color:var(--foreground)] shadow-sm ring-1 ring-[color:var(--brand)]" : "text-[color:var(--muted)]"}`}
                  >
                    {modelo}
                  </button>
                ))}
              </div>
            </div>

            {/* MOTORISTA */}
            <div data-step="2" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Motorista
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Motorista"
                  value={motoristaNome}
                  onChange={(e) => setMotoristaNome(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* TELEFONE MOTORISTA */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.16em] text-[color:var(--muted-soft)]">
                  Tel. motorista
                </span>
              </div>

              <div className="group relative overflow-hidden h-[44px] xl:h-[40px] rounded-[14px] border border-[color:var(--border-strong)] bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))] backdrop-blur-xl transition-all duration-300 hover:border-black/25 focus-within:border-[color:var(--brand)]/40 focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]">
                <input
                  type="text"
                  inputMode="tel"
                  aria-label="Telefone do motorista"
                  value={motoristaTelefone}
                  onChange={(e) =>
                    setMotoristaTelefone(formatPhone(e.target.value))
                  }
                  className="relative z-10 w-full h-full bg-transparent px-4 text-[12px] font-medium tracking-tight text-[color:var(--foreground)] placeholder:text-[color:var(--muted-soft)] outline-none"
                />
              </div>
            </div>

            {/* PLACA */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
        text-[10px]
        uppercase
        tracking-[0.16em]
        text-[color:var(--muted-soft)]
      "
                >
                  Placa
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
      group
      relative
      overflow-visible

      h-[44px] xl:h-[40px]

      rounded-[14px]

      border
      border-[color:var(--border-strong)]

      bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

      backdrop-blur-xl

      transition-all
      duration-300

      hover:border-black/25

      focus-within:border-[color:var(--brand)]/40

      focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
    "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
          absolute
          inset-0

          opacity-0
          group-hover:opacity-100

          transition-all
          duration-500

          bg-[radial-gradient(circle_at_85%_10%,rgba(16,185,129,0.08),transparent_60%)]
        "
                  />

                  <div
                    className="
          absolute
          inset-x-0
          top-0
          h-[1px]

          bg-gradient-to-r
          from-transparent
          via-white/30
          to-transparent
        "
                  />
                </div>

                <input
                  ref={placaInputRef}
                  type="text"
                  aria-label="Placa"
                  value={placa}
                  onFocus={(event) => {
                    if (isEditMode || compraOrigemId || placa || placaManualRef.current) return;
                    event.currentTarget.blur();
                    setCargaPickerOpen(true);
                  }}
                  onClick={(event) => {
                    // Fechar o seletor deixa o foco na placa: um novo toque precisa reabri-lo.
                    if (isEditMode || compraOrigemId || placa || placaManualRef.current || cargaPickerOpen) return;
                    event.currentTarget.blur();
                    setCargaPickerOpen(true);
                  }}
                  onBlur={() => { placaManualRef.current = false; }}
                  onChange={(e) => {
                    const placaNormalizada = normalizarPlaca(e.target.value);

                    setPlaca(placaNormalizada);

                    if (isEditMode) {
                      return;
                    }

                    if (compraOrigemId) return;
                    limparCompraOrigem();

                    if (placaNormalizada.length < 3) {
                      setComprasOrigemOptions([]);
                    }
                  }}
                  className="
        relative
        z-10

        w-full
        h-full

        bg-transparent

        px-4

        text-[14px]
        md:text-[12px]
        font-semibold

        uppercase
        tracking-[0.08em]

        text-[color:var(--foreground)]

        placeholder:text-[color:var(--muted-soft)]

        outline-none
      "
                />

                {!isEditMode &&
                  (buscandoComprasOrigem ||
                    erroBuscaOrigem ||
                    comprasOrigemOptions.length > 0) && (
                    <div
                      className="
            absolute
            left-0
            right-0

            bottom-full

            mb-2

            md:top-full
            md:bottom-auto
            md:mt-2
            md:mb-0

            z-[9999]

            max-h-[260px]

            overflow-y-auto

            rounded-[14px]

            border
            border-slate-200

            bg-white

            shadow-[0_18px_40px_rgba(15,23,42,0.14)]
          "
                    >
                      {buscandoComprasOrigem && (
                        <div className="px-3 py-2 text-[12px] text-slate-500">
                          Buscando compras...
                        </div>
                      )}

                      {erroBuscaOrigem && !buscandoComprasOrigem && (
                        <div className="px-3 py-2 text-[12px] text-red-600">
                          {erroBuscaOrigem}
                        </div>
                      )}

                      {!buscandoComprasOrigem &&
                        comprasOrigemOptions.map((compra) => (
                          <button
                            key={compra.id}
                            type="button"
                            onClick={() => selecionarCompraOrigem(compra)}
                            className="
                  w-full
                  border-t
                  border-slate-100
                  px-3
                  py-2
                  text-left
                  hover:bg-emerald-50
                  transition-colors
                "
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-slate-800">
                                Folha {compra.numeroFolha ?? "-"}
                              </span>

                              <span className="text-[11px] text-emerald-600">
                                {compra.placa}
                              </span>
                            </div>

                            <div className="mt-1 text-[11px] text-slate-500">
                              {formatDataCompra(compra.dataCompra)}
                              {" • "}
                              {formatWeightBR(compra.disponibilidadeMaximaExataKg ?? compra.kgBruto)}{" "}
                              kg
                              {" • "}
                              {formatNumberBR(
                                String(
                                  Math.trunc(compra.quantidadeFrutas ?? 0),
                                ),
                              )}{" "}
                              frutas
                              {" • "}
                              {compra.qualidadeFruta ?? "-"}
                            </div>
                          </button>
                        ))}
                    </div>
                  )}
              </div>

              {!isEditMode && compraOrigemId && (
                <div className="mt-2 flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-emerald-200/80 bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-800">
                  <span className="min-w-0 flex-1">✓ Carga vinculada • Folha {compraOrigemNumeroFolha ?? "—"}{selectedOrigin ? ` • ${formatWeightBR(selectedOrigin.disponibilidadeMaximaExataKg ?? "0")} kg disponíveis` : ""}</span>
                  <button type="button" onClick={() => setCargaPickerOpen(true)} className="min-h-9 font-semibold underline">Alterar carga</button>
                  {!contextOrigin.current && <button type="button" onClick={limparCompraOrigem} className="min-h-9 font-semibold underline">Remover vínculo</button>}
                </div>
              )}
              {isEditMode && compraOrigemNumeroFolha && (
                <div className="mt-2 flex min-h-[34px] items-center gap-2 rounded-[12px] border border-emerald-200/80 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
                  <span>✓</span>
                  <span>Compra vinculada • Folha {compraOrigemNumeroFolha}</span>
                </div>
              )}
              {!isEditMode && !compraOrigemId && (
                <button type="button" onClick={() => setCargaPickerOpen(true)} className="mt-1 min-h-9 text-[12px] font-semibold text-[color:var(--brand)] underline">Selecionar carga</button>
              )}
              {!isEditMode && (
                <CargaOrigemPicker
                  key={cargaPickerOpen ? "aberto" : "fechado"}
                  open={cargaPickerOpen}
                  selectedId={compraOrigemId}
                  onClose={() => { origemIntentRef.current += 1; setCargaPickerOpen(false); }}
                  onSelect={escolherCargaOrigem}
                  onManual={informarPlacaManualmente}
                />
              )}
            </div>
            {/* NÚMEROS */}
            <div data-step="2" className="col-span-1 @5xl:col-span-2 space-y-3">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Pedido / Romaneio
                </span>
              </div>

              {(
                <>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] border border-[color:var(--border-soft)] bg-white px-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={numeroVendaManual}
                      onChange={(event) => setNumeroVendaManual(event.target.checked)}
                      className="h-5 w-5 shrink-0 accent-[color:var(--brand)]"
                    />
                    <span className="min-w-0">
                      Informar numeração manual
                      <span className="block text-xs font-normal text-[color:var(--muted)]">{numeroVendaManual ? "Informe pedido e romaneio abaixo." : isEditMode ? "Mantém os identificadores atuais." : "Pedido e romaneio gerados automaticamente."}</span>
                    </span>
                  </label>
                  {numeroVendaManual && (
                    <div className="grid grid-cols-1 @@4xl:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span
                          className="
                            text-[10px]

                            uppercase

                            tracking-[0.16em]

                            text-[color:var(--muted-soft)]
                          "
                        >
                          Número do Pedido
                        </span>

                        <div
                          className="
                            group
                            relative
                            overflow-hidden

                            h-[42px]
                            xl:h-[40px]

                            rounded-[14px]

                            border
                            border-[color:var(--border-strong)]

                            bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                            backdrop-blur-xl

                            transition-all
                            duration-300

                            hover:border-black/25

                            focus-within:border-[color:var(--brand)]/40

                            focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                          "
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            value={numeroPedido}
                            onChange={(e) =>
                              handleNumeroPedidoChange(e.target.value)
                            }
                            className="
                              relative
                              z-10

                              w-full
                              h-full

                              bg-transparent

                              px-4

                              text-[14px]
                              md:text-[12px]
                              font-medium

                              tracking-tight

                              text-[color:var(--foreground)]

                              outline-none
                            "
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span
                          className="
                            text-[10px]

                            uppercase

                            tracking-[0.16em]

                            text-[color:var(--muted-soft)]
                          "
                        >
                          Número do Romaneio
                        </span>

                        <div
                          className="
                            group
                            relative
                            overflow-hidden

                            h-[42px]
                            xl:h-[40px]

                            rounded-[14px]

                            border
                            border-[color:var(--border-strong)]

                            bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                            backdrop-blur-xl

                            transition-all
                            duration-300

                            hover:border-black/25

                            focus-within:border-[color:var(--brand)]/40

                            focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                          "
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            value={numeroRomaneio}
                            onChange={(e) =>
                              handleNumeroRomaneioChange(e.target.value)
                            }
                            className="
                              relative
                              z-10

                              w-full
                              h-full

                              bg-transparent

                              px-4

                              text-[14px]
                              md:text-[12px]
                              font-medium

                              tracking-tight

                              text-[color:var(--foreground)]

                              outline-none
                            "
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>


            {/* PRODUTO */}
            <div data-step="3" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Produto
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(16,185,129,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Produto"
                  value={produto}
                  onChange={(e) => setProduto(e.target.value)}
                  placeholder="Melancia"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* CIDADE */}
            <div data-step="3" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Cidade
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Cidade"
                  value={cidadePreenchida}
                  onChange={(e) => setCidade(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* LOCAL DE ENTREGA */}
            <div data-step="3" className="col-span-1 @5xl:col-span-4 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Local de entrega
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Local de entrega"
                  value={localEntregaPreenchido}
                  onChange={(e) => setLocalEntrega(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* QUALIDADE */}
            <div data-step="3" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Qualidade
                </span>

                <span
                  className="
                    text-[10.5px]

                    uppercase

                    tracking-[0.12em]

                    text-emerald-600
                  "
                ></span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(16,185,129,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  aria-label="Qualidade"
                  value={qualidade}
                  onChange={(e) => setQualidade(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* TELEFONE */}
            <div data-step="3" className="col-span-1 @5xl:col-span-2 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Telefone
                </span>
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[44px] xl:h-[40px]

                  rounded-[14px]

                  border
                  border-[color:var(--border-strong)]

                  bg-[linear-gradient(180deg,rgba(255,255,255,0.82),rgba(248,250,252,0.68))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-black/25

                  focus-within:border-[color:var(--brand)]/40

                  focus-within:shadow-[0_0_0_3px_rgba(4,120,87,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-500

                      bg-[radial-gradient(circle_at_85%_10%,rgba(4,120,87,0.08),transparent_60%)]
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                <input
                  type="text"
                  inputMode="tel"
                  aria-label="Telefone do cliente"
                  value={telefonePreenchido}
                  onChange={(e) => setTelefone(e.target.value)}
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    px-4

                    text-[14px]
                    md:text-[12px]
                    font-medium

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />
              </div>
            </div>

            {/* PESO BRUTO */}
            <div data-step="3" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Peso bruto
                </span>

                {pesoBrutoNumber > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-emerald-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-emerald-600
                      "
                    >
                      estoque
                    </span>
                  </div>
                )}
              </div>

              {/* INPUT WRAPPER */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  md:h-[40px]

                  rounded-[12px]

                  border
                  border-emerald-300/70

                  bg-[linear-gradient(180deg,rgba(16,185,129,0.10),rgba(255,255,255,0.72))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-emerald-300/28

                  focus-within:border-emerald-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(16,185,129,0.10)]
                "
              >
                {/* ================================================= */}
                {/* FX */}
                {/* ================================================= */}

                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* LEFT ICON */}
                {/* ================================================= */}

                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    md:w-6
                    md:h-6

                    rounded-full

                    bg-emerald-500/12

                    border
                    border-emerald-300/70
                  "
                >
                  <div
                    className="
                      w-[6px]
                      h-[6px]

                      rounded-full

                      bg-emerald-500
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* INPUT */}
                {/* ================================================= */}

                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Peso bruto" aria-invalid={!!pesoBruto && !Number.isFinite(pesoBrutoNumber)} value={displayWeight(pesoBruto)}
                  onChange={(e) =>
                    handleMaskedChange(e, maskWeight, (next) => updateCommercialText(setPesoBruto, pesoBruto, next), displayWeight(pesoBruto))
                  }
                  placeholder="0"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-11
                    pr-4

                    text-[14px]
                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* ================================================= */}
                {/* RIGHT UNIT */}
                {/* ================================================= */}

                {pesoBrutoNumber > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-emerald-600
                    "
                  >
                    kg
                  </div>
                )}
              </div>
            {selectedOrigin&&<p className="mt-1 text-xs text-[color:var(--muted)]"><>Disponível nesta carga: <strong>{formatWeightBR(selectedOrigin.disponibilidadeMaximaExataKg)} kg</strong>. Saldo consultado, sem reserva.</></p>}</div>

            {/* PESO DESCONTO */}
            <div data-step="3" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Peso desconto
                </span>

                {pesoDescontoNumber > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-amber-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-amber-600
                      "
                    >
                      ajuste
                    </span>
                  </div>
                )}
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  md:h-[40px]

                  rounded-[12px]

                  border
                  border-amber-300/70

                  bg-[linear-gradient(180deg,rgba(251,191,36,0.08),rgba(255,255,255,0.72))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-amber-300/24

                  focus-within:border-amber-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(251,191,36,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(251,191,36,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* LEFT ICON */}
                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    md:w-6
                    md:h-6

                    rounded-full

                    bg-amber-500/10

                    border
                    border-amber-300/70
                  "
                >
                  <div
                    className="
                      w-[6px]
                      h-[6px]

                      rounded-full

                      bg-amber-500
                    "
                  />
                </div>

                {/* INPUT */}
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Peso desconto" aria-invalid={!!pesoDesconto && !Number.isFinite(pesoDescontoNumber)} value={displayWeight(pesoDesconto)}
                  onChange={(e) =>
                    handleMaskedChange(e, maskWeight, (next) => updateCommercialText(setPesoDesconto, pesoDesconto, next), displayWeight(pesoDesconto))
                  }
                  placeholder="0"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-11
                    pr-4

                    text-[14px]
                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* UNIT */}
                {pesoDescontoNumber > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-amber-600
                    "
                  >
                    kg
                  </div>
                )}
              </div>
            </div>

            {/* FRUTAS */}
            <div data-step="3" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Frutas vendidas
                </span>

                {quantidadeFrutasNumber > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-violet-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-violet-600
                      "
                    >
                      carga
                    </span>
                  </div>
                )}
              </div>

              {selectedOrigin && Number(selectedOrigin.quantidadeFrutas ?? 0) > 0 && (
                <p className="text-[11px] leading-tight text-[color:var(--muted)]">
                  Frutas na compra de origem: <strong className="tabular-nums">{Math.trunc(Number(selectedOrigin.quantidadeFrutas)).toLocaleString("pt-BR")}</strong>
                </p>
              )}

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  md:h-[40px]

                  rounded-[12px]

                  border
                  border-violet-300/70

                  bg-[linear-gradient(180deg,rgba(139,92,246,0.08),rgba(255,255,255,0.72))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-violet-300/24

                  focus-within:border-violet-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(139,92,246,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(139,92,246,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* LEFT ICON */}
                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    md:w-6
                    md:h-6

                    rounded-full

                    bg-violet-500/10

                    border
                    border-violet-300/70
                  "
                >
                  <div
                    className="
                      w-[6px]
                      h-[6px]

                      rounded-full

                      bg-violet-500
                    "
                  />
                </div>

                {/* INPUT */}
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Quantidade de frutas vendidas" aria-invalid={!!quantidadeFrutas && !Number.isFinite(quantidadeFrutasNumber)} value={displayInteger(quantidadeFrutas)}
                  onChange={(e) =>
                    handleMaskedChange(e, maskInteger, (next) => updateCommercialText(setQuantidadeFrutas, quantidadeFrutas, next), displayInteger(quantidadeFrutas))
                  }
                  placeholder="0"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-11
                    pr-4

                    text-[14px]
                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* UNIT */}
                {quantidadeFrutasNumber > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-violet-600
                    "
                  >
                    un
                  </div>
                )}
              </div>
            </div>
            {/* MÉDIA */}
            <div data-step="3" className="col-span-1 @5xl:col-span-3 space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Média
                </span>

                {mediaFruta > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-emerald-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-emerald-600
                      "
                    >
                      cálculo
                    </span>
                  </div>
                )}
              </div>

              {/* DISPLAY */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  md:h-[40px]

                  rounded-[12px]

                  border
                  border-emerald-300/70

                  bg-[linear-gradient(180deg,rgba(16,185,129,0.10),rgba(255,255,255,0.72))]

                  backdrop-blur-xl

                  transition-all
                  duration-300

                  hover:border-emerald-300/28

                  hover:shadow-[0_10px_30px_rgba(16,185,129,0.08)]
                "
              >
                {/* ================================================= */}
                {/* FX */}
                {/* ================================================= */}

                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* LEFT ICON */}
                {/* ================================================= */}

                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    md:w-7
                    md:h-7

                    md:w-6
                    md:h-6

                    rounded-full

                    bg-emerald-500/12

                    border
                    border-emerald-300/70
                  "
                >
                  <div
                    className="
                      w-[6px]
                      h-[6px]

                      rounded-full

                      bg-emerald-500
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* VALUE */}
                {/* ================================================= */}

                <div
                  className="
                    relative
                    z-10

                    h-full

                    flex
                    items-center
                    gap-3

                    pl-11
                    pr-4
                  "
                >
                  <p
                    className="
                      text-[14px]
                      font-semibold

                      tracking-tight

                      text-[color:var(--foreground)]
                    "
                  >
                    {mediaFruta > 0 ? `${formatDecimalBR(mediaFruta)} kg` : "-"}
                  </p>

                  {mediaFruta > 0 && (
                    <span
                      className="
                        text-[10.5px]
                        font-medium

                        tracking-[0.10em]

                        uppercase

                        text-emerald-600
                      "
                    >
                      média
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================================================= */}
        {/* FINANCEIRO */}
        {/* ================================================= */}

        <div data-step="4"
          className="
            col-span-1
            @3xl:col-span-2
            @5xl:col-span-3

            relative
            overflow-hidden

            rounded-[18px]
            xl:rounded-[16px]

            border
            border-[color:var(--border-strong)]

            bg-[linear-gradient(180deg,rgba(255,255,255,0.74),rgba(248,250,252,0.56))]

            backdrop-blur-xl

            p-3
            xl:p-3

            shadow-[0_10px_30px_rgba(15,23,42,0.06)]

            transition-all
            duration-300

            hover:border-black/25

            hover:shadow-[0_26px_70px_rgba(15,23,42,0.12)]
          "
        >
          {/* ================================================= */}
          {/* FX */}
          {/* ================================================= */}

          <div className="absolute inset-0 pointer-events-none">
            {/* GLOW */}
            <div
              className="
                absolute
                inset-0

                opacity-0
                group-hover:opacity-100

                transition-all
                duration-700

                bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.08),transparent_58%)]
              "
            />

            {/* LIGHT */}
            <div
              className="
                absolute
                inset-0

                bg-[linear-gradient(180deg,rgba(255,255,255,0.08),transparent_35%)]
              "
            />

            {/* TOP LINE */}
            <div
              className="
                absolute
                inset-x-0
                top-0
                h-[1px]

                bg-gradient-to-r
                from-transparent
                via-white/30
                to-transparent
              "
            />
          </div>

          {/* ================================================= */}
          {/* HEADER */}
          {/* ================================================= */}

          <div
            className="
              relative
              z-10

              flex
              flex-col
              sm:flex-row

              sm:items-center
              justify-between

              gap-3

              mb-2.5
            "
          >
            {/* ============================================= */}
            {/* LEFT */}
            {/* ============================================= */}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <div
                    className="
                      w-[7px]
                      h-[7px]

                      rounded-full

                      bg-emerald-500
                    "
                  />

                  <div
                    className="
                      absolute
                      inset-0

                      rounded-full

                      bg-emerald-500/60

                      blur-[4px]
                    "
                  />
                </div>

                <p
                  className="
                    text-[10.5px]

                    uppercase

                    tracking-[0.12em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  fechamento
                </p>
              </div>

              <h3
                className="
                  mt-2

                  text-[24px]

                  sm:text-[22px]

                  xl:text-[20px]

                  font-semibold

                  tracking-[-0.04em]

                  text-[color:var(--foreground)]
                "
              >
                Valores da venda
              </h3>
            </div>

          </div>

          <div className="space-y-3">
            {/* PREÇO DA MELANCIA */}
            <div className="space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Preço da melancia
                </span>


              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  xl:h-[40px]

                  rounded-[18px]

                  border
                  border-emerald-300/70

                  bg-[linear-gradient(180deg,rgba(16,185,129,0.10),rgba(255,255,255,0.72))]

                  backdrop-blur-md

                  transition-all
                  duration-300

                  hover:border-emerald-300/28

                  focus-within:border-emerald-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(16,185,129,0.10)]
                "
              >
                {/* ================================================= */}
                {/* FX */}
                {/* ================================================= */}

                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(16,185,129,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* ================================================= */}
                {/* LEFT ICON */}
                {/* ================================================= */}

                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    rounded-full

                    bg-emerald-500/12

                    border
                    border-emerald-300/70
                  "
                >
                  <span
                    className="
                      text-[11px]
                      font-semibold

                      text-emerald-600
                    "
                  >
                    R$
                  </span>
                </div>

                {/* ================================================= */}
                {/* INPUT */}
                {/* ================================================= */}

                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Preço da melancia" value={formatCurrencyInput(precoMelanciaInput)}
                  onChange={(e) =>
                    updateCommercialText(setPrecoMelanciaInput, precoMelanciaInput, normalizeMoneyEdit(e.target.value, precoMelanciaInput, e.nativeEvent), true)
                  }
                  placeholder="0,00"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-14
                    pr-4

                    text-[17px]
                    md:text-[12px]
                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* ================================================= */}
                {/* RIGHT LABEL */}
                {/* ================================================= */}

                {precoMelancia > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      md:text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-emerald-600
                    "
                  >
                    unitário
                  </div>
                )}
              </div>
            </div>


            {responsabilidade && (
              <ResponsabilidadeFreteSelector
                value={responsabilidade}
                onChange={(next) => { setResponsabilidade(next); if (next === "SEM_FRETE") setFreteTotalInput(""); if (next !== "EMPRESA_COBRA_DO_CLIENTE") setCustoTransportadorInput(""); setConfirmacaoComercial(undefined); }}
                valorFrete={formatCurrencyInput(freteTotalInput)}
                onValorFreteChange={(e) => updateCommercialText(setFreteTotalInput, freteTotalInput, normalizeMoneyEdit(e.target.value, freteTotalInput, e.nativeEvent as InputEvent), true)}
                frete={freteEfetivo}
                custoTransportador={formatCurrencyInput(custoTransportadorInput)}
                onCustoTransportadorChange={(e) => setCustoTransportadorInput(normalizeMoneyEdit(e.target.value, custoTransportadorInput, e.nativeEvent as InputEvent))}
                custo={custoTransportador}
                mercadoria={valorMelancia}
                total={valorTotal}
              />
            )}
            {!responsabilidade && !regraAtual && (
              <div className="min-w-0 space-y-1 rounded-xl border border-dashed border-[color:var(--border-soft)] p-2 text-xs text-[color:var(--muted)]">
                <p>Esta venda usa a regra de frete anterior ({modalidade === "VENDA_MAIS_FRETE" ? "Venda + frete" : "Venda colocada"}). O cálculo original é preservado ao editar outros dados.</p>
              </div>
            )}
            {!responsabilidade && (<>
            {/* VALOR DO FRETE */}
            <div className="space-y-1">
              {/* LABEL */}
              <div className="flex items-center justify-between">
                <span
                  className="
                    text-[10px]

                    uppercase

                    tracking-[0.16em]

                    text-[color:var(--muted-soft)]
                  "
                >
                  Valor do frete
                </span>

                {freteTotal > 0 && (
                  <div
                    className="
                      flex
                      items-center
                      gap-1.5
                    "
                  >
                    <div
                      className="
                        w-[4px]
                        h-[4px]

                        rounded-full

                        bg-amber-500
                      "
                    />

                    <span
                      className="
                        text-[10.5px]

                        uppercase

                        tracking-[0.12em]

                        text-amber-600
                      "
                    >
                      logística
                    </span>
                  </div>
                )}
              </div>

              {/* INPUT */}
              <div
                className="
                  group
                  relative
                  overflow-hidden

                  h-[42px]
                  xl:h-[40px]

                  rounded-[18px]

                  border
                  border-amber-300/70

                  bg-[linear-gradient(180deg,rgba(251,191,36,0.08),rgba(255,255,255,0.72))]

                  backdrop-blur-md

                  transition-all
                  duration-300

                  hover:border-amber-300/24

                  focus-within:border-amber-300/40

                  focus-within:shadow-[0_0_0_3px_rgba(251,191,36,0.10)]
                "
              >
                {/* FX */}
                <div className="absolute inset-0 pointer-events-none">
                  {/* GLOW */}
                  <div
                    className="
                      absolute
                      inset-0

                      opacity-0
                      group-hover:opacity-100

                      transition-all
                      duration-700

                      bg-[radial-gradient(circle_at_85%_12%,rgba(251,191,36,0.12),transparent_58%)]
                    "
                  />

                  {/* LIGHT */}
                  <div
                    className="
                      absolute
                      inset-0

                      bg-[linear-gradient(180deg,rgba(255,255,255,0.10),transparent_35%)]
                    "
                  />

                  {/* TOP LINE */}
                  <div
                    className="
                      absolute
                      inset-x-0
                      top-0
                      h-[1px]

                      bg-gradient-to-r
                      from-transparent
                      via-white/30
                      to-transparent
                    "
                  />
                </div>

                {/* LEFT ICON */}
                <div
                  className="
                    absolute
                    left-3
                    top-1/2
                    -translate-y-1/2

                    flex
                    items-center
                    justify-center

                    w-7
                    h-7

                    rounded-full

                    bg-amber-500/12

                    border
                    border-amber-300/70
                  "
                >
                  <span
                    className="
                      text-[11px]
                      font-semibold

                      text-amber-600
                    "
                  >
                    R$
                  </span>
                </div>

                {/* INPUT */}
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Valor do frete" value={formatCurrencyInput(freteTotalInput)}
                  onChange={(e) =>
                    updateCommercialText(setFreteTotalInput, freteTotalInput, normalizeMoneyEdit(e.target.value, freteTotalInput, e.nativeEvent), true)
                  }
                  placeholder="0,00"
                  className="
                    relative
                    z-10

                    w-full
                    h-full

                    bg-transparent

                    pl-14
                    pr-4

                    text-[14px]
                    md:text-[12px]

                    font-semibold

                    tracking-tight

                    text-[color:var(--foreground)]

                    placeholder:text-[color:var(--muted-soft)]

                    outline-none
                  "
                />

                {/* RIGHT LABEL */}
                {freteTotal > 0 && (
                  <div
                    className="
                      absolute
                      right-3
                      top-1/2
                      -translate-y-1/2

                      text-[11px]
                      md:text-[11px]
                      font-medium

                      tracking-[0.12em]

                      uppercase

                      text-amber-600
                    "
                  >
                    frete
                  </div>
                )}
              </div>
            </div>
            <ModalidadeVendaSelector regraAtual={regraAtual} value={modalidade} onChange={(value) => { setModalidade(value); if (isEditMode) setConfirmacaoComercial(undefined); }} />
            </>)}
            {/* TOTAL: apresentacao, nao editavel (valor derivado das formulas existentes) */}
            <dl className="min-w-0 space-y-1 rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--surface-100)] px-3 py-2 text-sm">
              <div className="flex min-w-0 items-baseline justify-between gap-3">
                <dt className="text-[color:var(--muted)]">{regraAtual ? (desconto > 0 ? "Valor da venda antes do desconto" : "Valor da venda") : confirmacaoComercial === ConfirmacaoComercial.NEGOCIAR ? "Valor negociado (antes do desconto)" : "Valor da mercadoria"}</dt>
                <dd className="min-w-0 break-words text-right font-semibold tabular-nums">{formatCurrency(regraAtual ? composicaoRegraAtual(modalidade, valorMelancia, freteTotal, 0).valorVenda : valorMelancia)}</dd>
              </div>
              {!responsabilidade && (!regraAtual || freteTotal > 0) && <div className="flex min-w-0 items-baseline justify-between gap-3">
                <dt className="text-[color:var(--muted)]">{regraAtual ? "Frete" : modalidade === "VENDA_MAIS_FRETE" ? "Valor do frete (somado)" : "Valor do frete (descontado)"}</dt>
                <dd className="min-w-0 break-words text-right font-semibold tabular-nums">{regraAtual ? "" : modalidade === "VENDA_MAIS_FRETE" ? "+ " : "− "}{formatCurrency(freteTotal)}</dd>
              </div>}
              {icmsDescontado > 0 && (
                <div className="flex min-w-0 items-baseline justify-between gap-3">
                  <dt className="text-[color:var(--muted)]">Adiantamento</dt>
                  <dd className="min-w-0 break-words text-right font-semibold tabular-nums">− {formatCurrency(icmsDescontado)}</dd>
                </div>
              )}
              {desconto > 0 && (
                <div className="flex min-w-0 items-baseline justify-between gap-3">
                  <dt className="text-[color:var(--muted)]">Desconto</dt>
                  <dd className="min-w-0 break-words text-right font-semibold tabular-nums">− {formatCurrency(desconto)}</dd>
                </div>
              )}
              <div role="status" aria-live="polite" className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 border-t border-[color:var(--border-soft)] pt-2">
                <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">{regraAtual ? "Valor a receber" : "Total da venda"}</dt>
                <dd className="min-w-0 break-words text-right text-[clamp(1.15rem,5.5vw,1.5rem)] font-semibold tabular-nums tracking-tight">{hasValue ? formatCurrency(valorTotal) : "—"}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* ============================================= */}
        {/* CONFIRMAÇÃO COMERCIAL + OBSERVAÇÕES (junto dos valores; mesmos campos e handlers) */}
        {/* ============================================= */}

        <div data-step="4" className="col-span-full relative z-10 min-w-0 space-y-3 rounded-[16px] border border-[color:var(--border-soft)] bg-white p-3 sm:p-4">
        {isEditMode && <AvisoPagamentosEdicao tipo="venda" pago={pagoNaVenda} confirmado={confirmaPagamentos} onChange={setConfirmaPagamentos} />}
        {isEditMode && <label className="block text-sm font-medium">Motivo da alteração comercial ou financeira<textarea value={motivoAlteracao} maxLength={2000} onChange={e=>setMotivoAlteracao(e.target.value)} className="mt-1 min-h-20 w-full rounded-xl border p-3"/><span className="text-xs text-slate-600">Obrigatório quando houver alteração comercial efetiva.</span></label>}
          <CommercialConfirmation
            value={confirmacaoComercial}
            onChange={(value) => { setConfirmacaoComercial(value); setNegotiating(value === ConfirmacaoComercial.NEGOCIAR); }}
            label="valor da mercadoria"
            creation={!isEditMode}
          />
          {negotiating && (
            <label className="block text-sm space-y-2">
              <span>Valor negociado da mercadoria, antes do desconto (R$)</span>
              <input className="input-base" inputMode="decimal"
                aria-label="Valor negociado da mercadoria" value={formatCurrencyInput(valorNegociadoInput)}
                onChange={(event) => { const next = normalizeMoneyEdit(event.target.value, valorNegociadoInput, event.nativeEvent); if (parseCurrency(next) !== parseCurrency(valorNegociadoInput)) setConfirmacaoComercial(undefined); setValorNegociadoInput(next); }} />
            </label>
          )}
          <details
            className="rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--surface-100)]"
            open={informacoesAdicionaisAbertas ?? informacoesAdicionaisPreenchidas}
            onToggle={(event) => setInformacoesAdicionaisAbertas(event.currentTarget.open)}
          >
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-sm font-semibold">
              <span>Informações adicionais</span>
              <span className="text-xs font-normal text-[color:var(--muted)]">{informacoesAdicionaisPreenchidas ? "Preenchido" : "ICMS, vencimento, desconto, observações"}</span>
            </summary>
            <div className="space-y-3 px-3 pb-3">
              <div className="hmn-field-grid">
                <label className="block min-w-0 text-sm space-y-2">
                  <span>{isEditMode ? "Novo vencimento (em branco mantém o atual)" : "Vencimento (opcional)"}</span>
                  <input type="date" className="input-base" aria-label="Vencimento da venda" value={vencimento} onChange={(event) => setVencimento(event.target.value)} />
                </label>
                <label className="block min-w-0 text-sm space-y-2">
                  <span>Desconto (R$)</span>
                  <input className="input-base" inputMode="numeric" aria-label="Desconto (R$)" placeholder="0,00" aria-invalid={erroDesconto}
                    value={formatCurrencyInput(descontoInput)}
                    onChange={(event) => setDescontoInput(normalizeMoneyEdit(event.target.value, descontoInput, event.nativeEvent))} />
                  {erroDesconto && <span role="alert" className="block text-xs text-red-700">{MENSAGEM_DESCONTO_INVALIDO}</span>}
                </label>
                <label className="block min-w-0 text-sm space-y-2">
                  <span>ICMS / outros (R$, opcional)</span>
                  <input className="input-base" inputMode="numeric" aria-label="ICMS / outros da venda" placeholder="0,00"
                    value={formatCurrencyInput(icmsInput)}
                    onChange={(event) => updateCommercialText(setIcmsInput, icmsInput, normalizeMoneyEdit(event.target.value, icmsInput, event.nativeEvent), true)} />
                </label>
              </div>
              <label className="block text-sm space-y-2">
                <span>Observações</span>
                <textarea className="input-base min-h-[88px]" rows={3}
                  value={observacoes} onChange={(event) => setObservacoes(event.target.value)} />
              </label>
            </div>
          </details>
        </div>

        {/* ============================================= */}
        {/* FEEDBACK */}
        {/* ============================================= */}

        <div
          className="
                col-span-1
                @5xl:col-span-3

                relative
                z-10

                flex
                flex-col
                justify-between

                gap-4
              "
        >
          {/* ========================================= */}
          {/* ERRO */}
          {/* ========================================= */}

          {error && (
            <div
              className="
                    relative
                    overflow-hidden

                    px-3
                    py-2.5

                    rounded-[18px]

                    border
                    border-red-200

                    bg-[linear-gradient(135deg,rgba(254,242,242,0.96),rgba(254,226,226,0.88))]

                    shadow-[0_10px_24px_rgba(239,68,68,0.10)]
                  "
            >
              {/* FX */}
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute inset-0 opacity-[0.04] bg-[radial-gradient(circle,rgba(239,68,68,0.7)_1px,transparent_1px)] bg-[size:18px_18px]" />

                <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-red-300/60 to-transparent" />
              </div>

              <div className="relative z-10 flex items-start gap-2">
                {/* DOT */}
                <div className="mt-[3px] relative shrink-0">
                  <div className="w-[7px] h-[7px] rounded-full bg-red-500" />

                  <div className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-40" />
                </div>

                {/* CONTENT */}
                <div className="min-w-0">
                  <p
                    className="
                          text-[10.5px]
                          uppercase
                          tracking-[0.18em]

                          text-red-500/80
                        "
                  >
                    Erro operacional
                  </p>

                  <p
                    className="
                          mt-1.5

                          text-[12px]
                          md:text-[11px]
                          leading-relaxed

                          font-medium

                          text-red-700
                        "
                  >
                    {error}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ========================================= */}
          {/* SUCCESS */}
          {/* ========================================= */}

          {success && (
            <div
              className="
      flex
      w-full
      xl:justify-center
    "
            >
              <div
                className="
        flex

        items-center

        justify-center

        gap-2

        w-full

        max-w-[220px]

        min-h-[42px]

        px-5
        py-2

        rounded-full

        border
        border-emerald-200/80

        bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(248,250,252,0.86))]

        backdrop-blur-xl

        shadow-[0_10px_30px_rgba(16,185,129,0.08)]

        animate-in
        fade-in
        duration-300
      "
              >
                <div
                  className="
          flex
          items-center
          justify-center

          w-6
          h-6

          rounded-full

          bg-emerald-500
        "
                >
                  <svg
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="w-3.5 h-3.5 text-white"
                  >
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M16.704 5.29a1 1 0 010 1.42l-7.2 7.2a1 1 0 01-1.414 0L3.296 9.116a1 1 0 111.414-1.414l4.087 4.086 6.493-6.497a1 1 0 011.414 0z"
                    />
                  </svg>
                </div>

                <span
                  className="
          min-w-0
          whitespace-normal

          text-center
          text-[11px]
          leading-tight

          font-medium
          tracking-[0.01em]

          text-emerald-700
        "
                >
                  {successClientePendente
                    ? "Venda registrada • Cliente pendente"
                    : "Venda Finalizada"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* REVISÃO (mobile/tablet): leitura dos valores já calculados acima, sem nova fórmula */}
        <section data-step="5" data-step-review aria-labelledby={`${formRootId}-revisao`} className="col-span-full relative z-10 min-w-0 rounded-[16px] border border-[color:var(--border-soft)] bg-white p-3 sm:p-4">
          <h3 id={`${formRootId}-revisao`} className="mb-2 text-[15px] font-semibold">Revisão da venda</h3>
          <ReviewList rows={revisaoVenda} />
          <div className="mt-2">
            <PendingFields items={pendenciasVenda} onGo={goToStep} />
          </div>
        </section>

        {!isEditMode && success && !successClientePendente && romaneioSalvo && (
          <div className="col-span-full relative z-10 min-w-0">
            <RomaneioShareActions key={romaneioSalvo.documentUrl} {...romaneioSalvo} />
          </div>
        )}

        {/* ============================================= */}
        {/* BOTÃO FINAL */}
        {/* ============================================= */}

        <div data-step="5"
          className="
                col-span-1
                @5xl:col-span-3

                flex
                flex-col
                gap-3

                -translate-y-0

              "
        >

          {!isEditMode && !cliente && confirmandoSemCliente && (
            <div
              className="
                w-full
                xl:w-[340px]

                rounded-[16px]

                border
                border-amber-200

                bg-amber-50

                px-4
                py-3
              "
            >
              <p className="text-sm font-semibold text-amber-900">
                Registrar venda sem cliente?
              </p>

              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                A venda será registrada agora e movimentará estoque e
                financeiro. Pagamento, faturamento e romaneio ficarão bloqueados
                até um cliente ser vinculado.
              </p>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setConfirmandoSemCliente(false)}
                  disabled={saving}
                  className="h-11 w-full rounded-xl border border-amber-200 bg-white px-3 text-sm font-medium text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Voltar
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void handleSubmit("SEM_CLIENTE");
                  }}
                  disabled={!podeRegistrarSemCliente}
                  className="h-11 w-full rounded-xl border border-amber-700 bg-amber-700 px-3 text-sm font-semibold text-white transition hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? "Registrando..." : "Confirmar registro"}
                </button>
              </div>
            </div>
          )}

          <motion.button
            whileTap={{
              scale: 0.985,
            }}
            onClick={() => {
              void handleSubmit("NORMAL");
            }}
            disabled={
              saving ||
              conflitosVenda.length > 0 ||
              !cliente ||
              !pesoBrutoNumber ||
              !precoMelancia ||
              (!isEditMode && !quantidadeFrutasNumber) ||
              !valorTotal ||
              !numerosOperacionaisValidos
            }
            className={`hidden 
                  group
                  relative
                  overflow-hidden

                  w-full

                  xl:w-[340px]

                  h-[56px]

                  xl:h-[50px]

                  rounded-[16px]

                  border

                  backdrop-blur-sm

                  transition-all
                  duration-500

                  ${
                    saving ||
                    !cliente ||
                    !pesoBrutoNumber ||
                    !precoMelancia ||
                    (!isEditMode && !quantidadeFrutasNumber) ||
                    !valorTotal ||
                    !numerosOperacionaisValidos
                      ? `
  border-[color:var(--border-strong)]

  bg-[linear-gradient(135deg,#0f172a,#1e293b)]

  text-white

  shadow-[0_10px_28px_rgba(15,23,42,0.22)]

  opacity-60
  cursor-not-allowed
`
                      : `
                        border-emerald-300/70

                        bg-[linear-gradient(135deg,#059669,#047857)]

                        text-white

                        shadow-[0_14px_36px_rgba(16,185,129,0.20)]

                        hover:translate-y-[-2px]

                        hover:shadow-[0_34px_90px_rgba(16,185,129,0.42)]

                        active:scale-[0.985]
                      `
                  }
                `}
          >
            {/* ================================================= */}
            {/* FX */}
            {/* ================================================= */}

            {!creating &&
              !(
                !cliente ||
                !pesoBrutoNumber ||
                !precoMelancia ||
                (!isEditMode && !quantidadeFrutasNumber) ||
                !valorTotal ||
                !numerosOperacionaisValidos
              ) && (
                <>
                  {/* SHINE */}
                  <div
                    className="
                          absolute
                          inset-0

                          opacity-0
                          group-hover:opacity-100

                          transition-all
                          duration-1000

                          bg-[linear-gradient(120deg,transparent,rgba(255,255,255,0.18),transparent)]

                          translate-x-[-140%]
                          group-hover:translate-x-[140%]
                        "
                  />

                  {/* GLOW */}
                  <div
                    className="
                          absolute
                          inset-0

                          
                          group-hover:opacity-100

                          transition-all
                          duration-500

                          bg-[radial-gradient(circle_at_82%_18%,rgba(255,255,255,0.22),transparent_60%)]
                        "
                  />

                  {/* TOP LIGHT */}
                  <div
                    className="
                          absolute
                          inset-x-0
                          top-0
                          h-[1px]

                          bg-gradient-to-r
                          from-transparent
                          via-white/50
                          to-transparent
                        "
                  />
                </>
              )}

            {/* ================================================= */}
            {/* CONTEÚDO */}
            {/* ================================================= */}

            <div
              className="
  relative
  z-10

  h-full

  flex
  justify-center
  xl:justify-between


  gap-4

  px-4
"
            >
              {/* ============================================= */}
              {/* TOP */}
              {/* ============================================= */}

              <div className="flex items-center justify-between gap-4">
                {/* STATUS */}
                <div className="flex items-center gap-2">
                  {/* DOT */}
                  <div
                    className={`
        w-[8px]
        h-[8px]

        rounded-full

        shrink-0

        ${saving ? "bg-white" : "bg-emerald-300"}
      `}
                  />

                  {/* LABEL */}
                  <div className="flex items-center gap-1 leading-none">
                    <span
                      className="
          text-[10.5px]

          uppercase

          tracking-[0.16em]

          text-white/72
        "
                    >
                      operação
                    </span>

                    <div
                      className="
          w-[3px]
          h-[3px]

          rounded-full

          bg-white/20
        "
                    />

                    <span
                      className="
          text-[11px]
          font-medium

          tracking-tight

          text-white/88
        "
                    >
                      Prévia</span>
                  </div>
                </div>

                {/* BADGE */}
                <div
                  className="
  shrink-0

  flex
  items-center
  gap-1

  h-[22px]

  px-1.8

  rounded-full

  border
  border-white/80

  bg-white/[0.04]
"
                >
                  <div
                    className="
        w-[3.5px]
        h-[3.5px]

        rounded-full

        bg-white/80
      "
                  />

                  <span
                    className="
        text-[10.5px]

        uppercase

        tracking-[0.14em]

        text-white/72
      "
                  >
                    venda
                  </span>
                </div>
              </div>

              {/* ============================================= */}
              {/* CENTER */}
              {/* ============================================= */}

              <div className="flex items-center gap-3">
                {/* LOADER */}
                {creating && (
                  <div
                    className="
                          shrink-0

                          w-4
                          h-4

                          border-[2px]
                          border-white/20
                          border-t-white

                          rounded-full

                          animate-spin
                        "
                  />
                )}

                {/* TEXT */}
                <div className="space-y-0">
                  <span
                    className="
                          block

                          text-[18px]

                          sm:text-[17px]
                          xl:text-[17px]

                          font-semibold

                          leading-none

                          tracking-tight
                        "
                  >
                    {saving ? "Registrando venda..." : "Finalizar venda"}
                  </span>
                </div>
              </div>
            </div>
          </motion.button>

          {!isEditMode && !cliente && !confirmandoSemCliente && (
            <button
              type="button"
              onClick={() => setConfirmandoSemCliente(true)}
              disabled={!podeRegistrarSemCliente}
              className="
                h-11
                w-full
                xl:w-[340px]

                rounded-xl

                border
                border-amber-200

                bg-amber-50

                px-4

                text-sm
                font-medium

                text-amber-800

                transition
                hover:bg-amber-100

                disabled:cursor-not-allowed
                disabled:opacity-60
              "
            >
              Registrar sem cliente
            </button>
          )}
        </div>
      </div>

      {((pesoBruto && !Number.isFinite(pesoBrutoNumber)) || (pesoDesconto && !Number.isFinite(pesoDescontoNumber)) || (quantidadeFrutas && !Number.isFinite(quantidadeFrutasNumber))) && <p role="alert" className="text-sm text-red-700">Confira os pesos em pt-BR e a quantidade inteira de frutas. Valores negativos ou malformados não podem ser confirmados.</p>}
      {/* RODAPÉ DE ETAPAS (mobile/tablet): navegação + resumo já calculado */}
      <FormStepFooter always action={<button type="button" onClick={() => {
              void handleSubmit("NORMAL");
            }} disabled={
              saving ||
              conflitosVenda.length > 0 ||
              !cliente ||
              !pesoBrutoNumber ||
              !precoMelancia ||
              (!isEditMode && !quantidadeFrutasNumber) ||
              !valorTotal ||
              !numerosOperacionaisValidos
            } className="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50">Confirmar venda</button>}
        current={formStep}
        total={VENDA_STEPS.length}
        flush={isEditMode}
        onBack={() => goToStep(Math.max(1, formStep - 1))}
        onNext={() => goToStep(Math.min(VENDA_STEPS.length, formStep + 1))}
        summary={
          <div className="grid grid-cols-2 gap-3">
            <SummaryPair label="Peso líquido" value={formatKgDisplay(pesoLiquido)} />
            <SummaryPair label="Total da venda" value={formatCurrency(valorTotal)} tone="brand" />
          </div>
        }
      />
    </motion.div>
  );
}
