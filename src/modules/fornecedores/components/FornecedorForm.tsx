"use client";

import { useEffect } from "react";

import { useForm } from "react-hook-form";

import type {
  CreateFornecedorPayload,
  Fornecedor,
} from "../services/fornecedores.service";

////////////////////////////////////////////////////////////
// TYPES
////////////////////////////////////////////////////////////

interface Props {
  fornecedor?: Fornecedor | null;

  loading?: boolean;

  onSubmit: (data: FormData) => Promise<void> | void;
  onCancel?: () => void;
}

////////////////////////////////////////////////////////////
// FORM DATA
////////////////////////////////////////////////////////////

type FormData = CreateFornecedorPayload & {
  nome: string;

  sobrenome?: string;

  telefone?: string;

  estado?: string;

  observacoes?: string;

  criarFazenda?: boolean;

  nomeFazenda?: string;

  cidadeFazenda?: string;

  estadoFazenda?: string;
};

////////////////////////////////////////////////////////////
// COMPONENT
////////////////////////////////////////////////////////////

export function FornecedorForm({
  fornecedor,
  loading = false,
  onSubmit,
  onCancel,
}: Props) {
  ////////////////////////////////////////////////////////////
  // FORM
  ////////////////////////////////////////////////////////////

  const {
    register,
    handleSubmit,
    reset,
    resetField,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    defaultValues: {
      nome: "",

      sobrenome: "",

      telefone: "",

      estado: "",

      observacoes: "",

      criarFazenda: false,

      nomeFazenda: "",

      cidadeFazenda: "",

      estadoFazenda: "",
    },
  });

  const criarFazenda = watch("criarFazenda");

  useEffect(() => {
    if (!criarFazenda) {
      resetField("nomeFazenda");

      resetField("cidadeFazenda");

      resetField("estadoFazenda");
    }
  }, [criarFazenda, resetField]);

  ////////////////////////////////////////////////////////////
  // LOAD DATA
  ////////////////////////////////////////////////////////////

  useEffect(() => {
    if (!fornecedor) {
      reset();

      return;
    }

    reset({
      nome: fornecedor.nome,

      sobrenome: fornecedor.sobrenome ?? "",

      telefone: fornecedor.telefone ?? "",

      estado: fornecedor.estado ?? "",

      observacoes: fornecedor.observacoes ?? "",
    });
  }, [fornecedor, reset]);

  ////////////////////////////////////////////////////////////
  // SUBMIT
  ////////////////////////////////////////////////////////////

  async function submit(data: FormData) {

    await onSubmit({
      nome: data.nome.trim(),

      sobrenome: data.sobrenome?.trim() || undefined,

      telefone: data.telefone?.trim() || undefined,

      estado: data.estado?.trim().toUpperCase() || undefined,

      observacoes: data.observacoes?.trim() || undefined,

      criarFazenda: data.criarFazenda,

      nomeFazenda: data.nomeFazenda?.trim() || undefined,

      cidadeFazenda: data.cidadeFazenda?.trim() || undefined,

      estadoFazenda: data.estadoFazenda?.trim().toUpperCase() || undefined,
    });
  }

  ////////////////////////////////////////////////////////////
  // RENDER
  ////////////////////////////////////////////////////////////

  return (
    <form
      onSubmit={handleSubmit(submit)}
      className="
        w-full space-y-3
      "
    >
      <div
        className="
    grid grid-cols-1 min-[400px]:grid-cols-2 gap-3
  "
      >
        {/* NOME */}

        <div className="space-y-1">
          <label
            className="
        text-[12px] font-medium text-[color:var(--muted)]
      "
          >
            Nome
          </label>

          <input
            {...register("nome", {
              required: "Nome é obrigatório",

              minLength: {
                value: 2,

                message: "Nome muito curto",
              },
            })}
            className="
        w-full

        h-11 sm:h-10

        px-3

        rounded-xl

        border

        border-[color:var(--border-soft)]

        bg-[color:var(--surface-100)]

        text-[16px]
        md:text-[14px]

        outline-none
      "
          />

          {errors.nome && (
            <p
              className="
          text-xs

          text-red-500
        "
            >
              {errors.nome.message}
            </p>
          )}
        </div>

        {/* SOBRENOME */}

        <div className="space-y-1">
          <label
            className="
        text-[12px] font-medium text-[color:var(--muted)]
      "
          >
            Sobrenome
          </label>

          <input
            {...register("sobrenome")}
            className="
        w-full

        h-11 sm:h-10

        px-3

        rounded-xl

        border

        border-[color:var(--border-soft)]

        bg-[color:var(--surface-100)]

        text-[16px]
        md:text-[14px]

        outline-none
      "
          />
        </div>
      </div>

      {/* TELEFONE */}

      <div
        className="
    grid grid-cols-[minmax(0,1fr)_88px] sm:grid-cols-[1fr_120px] gap-3
  "
      >
        {/* TELEFONE */}

        <div className="space-y-1">
          <label
            className="
        text-[12px] font-medium text-[color:var(--muted)]
      "
          >
            Telefone
          </label>

          <input
            {...register("telefone")}
            inputMode="tel"
            className="
        w-full

        h-11 sm:h-10

        px-3

        rounded-xl

        border

        border-[color:var(--border-soft)]

        bg-[color:var(--surface-100)]

        text-[16px]
        md:text-[14px]

        outline-none
      "
          />
        </div>

        {/* UF */}

        <div className="space-y-1">
          <label
            className="
        text-[12px] font-medium text-[color:var(--muted)]
      "
          >
            UF
          </label>

          <input
            {...register("estado")}
            maxLength={2}
            className="
        w-full

        h-11 sm:h-10

        px-3

        rounded-xl

        border

        border-[color:var(--border-soft)]

        bg-[color:var(--surface-100)]

        text-[16px]
        md:text-[14px]

        outline-none

        uppercase
      "
          />
        </div>
      </div>

      {/* FAZENDA OPCIONAL */}

      <div
        className="
    rounded-xl border border-[color:var(--border-soft)] bg-[color:var(--surface-100)] p-3 space-y-3
  "
      >
        <label
          className="
      flex
      items-start

      gap-3

      cursor-pointer
    "
        >
          <input
            type="checkbox"
            {...register("criarFazenda")}
            className="
        mt-1

        h-5
        w-5

        md:h-4
        md:w-4
      "
          />

          <div>
            <p
              className="
          text-sm

          font-semibold
        "
            >
              Cadastrar fazenda
            </p>

            <p
              className="
          text-xs

          text-[color:var(--muted)]
        "
            >
              Opcional.
            </p>
          </div>
        </label>

        {criarFazenda && (
          <>
            <div className="space-y-1">
              <label
                className="
      text-[12px] font-medium text-[color:var(--muted)]
    "
              >
                Nome da Fazenda
              </label>

              <input
                {...register("nomeFazenda", {
                  validate: (value) => {
                    if (criarFazenda && !value?.trim()) {
                      return "Informe o nome da fazenda";
                    }

                    return true;
                  },
                })}
                className="
      w-full

      h-11 sm:h-10

      px-3

      rounded-xl

      border

      border-[color:var(--border-soft)]

      text-[16px]
      md:text-[14px]

      bg-white

      outline-none
    "
              />

              {errors.nomeFazenda && (
                <p
                  className="
        text-xs

        text-red-500
      "
                >
                  {errors.nomeFazenda.message}
                </p>
              )}
            </div>

            <div
              className="
          grid grid-cols-[minmax(0,1fr)_88px] sm:grid-cols-[1fr_120px] gap-3
        "
            >
              <div className="space-y-1">
                <label
                  className="
              text-[12px] font-medium text-[color:var(--muted)]
            "
                >
                  Cidade
                </label>

                <input
                  {...register("cidadeFazenda")}
                  className="
              w-full

              h-11 sm:h-10

              px-3

              rounded-xl

              border

              border-[color:var(--border-soft)]

              text-[16px]
              md:text-[14px]

              bg-white

              outline-none
            "
                />
              </div>

              <div className="space-y-1">
                <label
                  className="
              text-[12px] font-medium text-[color:var(--muted)]
            "
                >
                  UF
                </label>

                <input
                  {...register("estadoFazenda")}
                  maxLength={2}
                  className="
              w-full

              h-11 sm:h-10

              px-3

              rounded-xl

              border

              border-[color:var(--border-soft)]

              text-[16px]
              md:text-[14px]

              bg-white

              outline-none

              uppercase
            "
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* OBSERVAÇÕES */}

      <div className="space-y-2">
        <label
          className="

            text-[12px] font-medium text-[color:var(--muted)]
          "
        >
          Observações
        </label>

        <textarea
          rows={3}
          {...register("observacoes")}
          className="
            w-full

            px-3
            py-2

            rounded-xl

            border

            border-[color:var(--border-soft)]

            bg-[color:var(--surface-100)]

            text-[16px]
            md:text-[14px]

            resize-none

            outline-none
          "
        />
      </div>

      {/* AÇÕES */}
      <div className="sticky bottom-0 -mx-1 flex flex-col-reverse gap-2 bg-white px-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] pt-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="min-h-11 w-full rounded-xl px-4 text-[13px] font-medium text-[color:var(--muted)] hover:bg-[color:var(--surface-200)] disabled:opacity-50 sm:w-auto"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className="min-h-11 w-full rounded-xl bg-[color:var(--brand)] px-5 text-[14px] font-semibold text-white transition-colors hover:opacity-95 disabled:opacity-50 sm:w-auto"
        >
          {loading
            ? "Salvando..."
            : fornecedor
              ? "Atualizar fornecedor"
              : "Cadastrar fornecedor"}
        </button>
      </div>
    </form>
  );
}
