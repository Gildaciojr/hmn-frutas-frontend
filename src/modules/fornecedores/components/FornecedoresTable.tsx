"use client";
import ui from "@/ui/operational/operational.module.css";
import { NovoFornecedorCard } from "./NovoFornecedorCard";
import { FiltroSituacaoCadastro, type SituacaoCadastro } from "@/modules/gestao/GestaoRegistro";
import { CadastroBotoes, ExcluirCadastro } from "@/modules/gestao/ExcluirCadastro";

import { useEffect, useMemo, useRef, useState } from "react";

import { Building2, Landmark, Search } from "lucide-react";

import { useFornecedores } from "../hooks/useFornecedores";

import { useFornecedorResumo } from "../hooks/useFornecedores";

import { FornecedorModal } from "./FornecedorModal";

import { FornecedorFinanceiroModal } from "./FornecedorFinanceiroModal";

import type { Fornecedor } from "../services/fornecedores.service";
import { matchesSearch } from "@/shared/utils/search-match";

////////////////////////////////////////////////////////////
// HELPERS
////////////////////////////////////////////////////////////

function nomeCompleto(fornecedor: Fornecedor) {
  return [fornecedor.nome, fornecedor.sobrenome].filter(Boolean).join(" ");
}

function currency(value: string | number | null | undefined) {
  return Number(value ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

////////////////////////////////////////////////////////////
// ROW
////////////////////////////////////////////////////////////

function FornecedorRow({
  fornecedor,
  onOpenFornecedor,
  onOpenFinanceiro,

  onEditar,

  onSituacao,
}: {
  fornecedor: Fornecedor;

  onOpenFornecedor: (fornecedor: Fornecedor) => void;

  onOpenFinanceiro: (fornecedor: Fornecedor) => void;

  onEditar: (fornecedor: Fornecedor) => void;

  onSituacao: (fornecedor: Fornecedor) => void;
}) {
  ////////////////////////////////////////////////////////////
  // MODAIS
  ////////////////////////////////////////////////////////////

  ////////////////////////////////////////////////////////////
  // RESUMO
  ////////////////////////////////////////////////////////////

  // Uma consulta por linha: só as linhas visíveis buscam, para a lista não congestionar as demais leituras.
  const linhaRef = useRef<HTMLTableRowElement>(null);
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    const linha = linhaRef.current;
    if (!linha) return;
    const observador = new IntersectionObserver(([entrada]) => setVisivel(entrada.isIntersecting), { rootMargin: "200px" });
    observador.observe(linha);
    return () => observador.disconnect();
  }, []);

  const { data } = useFornecedorResumo(fornecedor.id, visivel);

  const resumo = data?.resumo;

  ////////////////////////////////////////////////////////////
  // LIMITES
  ////////////////////////////////////////////////////////////

  const totalCompras = resumo?.totalCompras ?? 0;

  ////////////////////////////////////////////////////////////
  // RENDER
  ////////////////////////////////////////////////////////////

  return (
    <tr
      ref={linhaRef}
      className="
          border-b border-[color:rgba(15,23,42,0.04)]

          hover:bg-slate-50/70
          transition-colors
duration-200
        "
    >
      <td className="px-5 py-4">
        <div>
          <div
            className="
    text-[15px]
    font-semibold

    tracking-[-0.02em]

    text-[color:var(--foreground)]
  "
          >
            {fornecedor.nome} {fornecedor.sobrenome}
          </div>

          <div
            className="
                text-[14px]

                text-[color:var(--muted-soft)]
              "
          >
            {fornecedor.telefone}
          </div>
        </div>
      </td>

      <td className="px-4 py-4">{fornecedor.estado || "-"}</td>

      <td className="px-4 py-4">{resumo?.quantidadeFazendas ?? 0}</td>

      <td className="px-4 py-4">{totalCompras}</td>

      <td className="px-4 py-4">{resumo?.alertasAtivos ?? 0}</td>

      <td className="px-4 py-4">
        <div
          className="
              flex

              flex-col

              sm:flex-row
              sm:items-center

              gap-3

              w-full
              lg:w-auto
            "
        >
          <button
            onClick={() => onOpenFornecedor(fornecedor)}
            className="
  h-[42px]
  md:h-[36px]

  px-3

  rounded-[12px]

  border
  border-[color:var(--border-soft)]

  bg-white

  flex
  items-center
  gap-2

  text-[13px]
  font-medium

  transition-all
  duration-300

  hover:border-emerald-200
  hover:bg-emerald-50/70
"
          >
            <Building2 size={14} />
            Detalhes
          </button>

          <button
            onClick={() => onOpenFinanceiro(fornecedor)}
            className="
                h-[42px]
                md:h-9

                px-3

                rounded-xl

                border

                flex
                items-center
                gap-2

                hover:border-emerald-400
hover:bg-emerald-50/20
              "
          >
            <Landmark size={14} />
            Financeiro
          </button>

          <CadastroBotoes
            nome={nomeCompleto(fornecedor)}
            ativo={fornecedor.ativo}
            onEditar={() => onEditar(fornecedor)}
            onSituacao={() => onSituacao(fornecedor)}
          />
        </div>
      </td>
    </tr>
  );
}

////////////////////////////////////////////////////////////
// COMPONENT
////////////////////////////////////////////////////////////

export function FornecedoresTable() {
  ////////////////////////////////////////////////////////////
  // QUERY
  ////////////////////////////////////////////////////////////

  const { fornecedores: todosFornecedores, loading } = useFornecedores(true);
  const [situacaoCadastro,setSituacaoCadastro]=useState<SituacaoCadastro>('ATIVOS');
  const fornecedores=useMemo(()=>todosFornecedores.filter(f=>situacaoCadastro==='TODOS'||(f.ativo!==false)===(situacaoCadastro==='ATIVOS')),[todosFornecedores,situacaoCadastro]);

  ////////////////////////////////////////////////////////////
  // SEARCH
  ////////////////////////////////////////////////////////////

  const [search, setSearch] = useState("");

  const [fornecedorSelecionado, setFornecedorSelecionado] =
    useState<Fornecedor | null>(null);

  const [fornecedorModalOpen, setFornecedorModalOpen] = useState(false);

  const [editar, setEditar] = useState(false);

  const [situacaoDe, setSituacaoDe] = useState<Fornecedor | null>(null);

  function abrirEdicao(item: Fornecedor) {
    setEditar(true);
    setFornecedorSelecionado(item);
    setFornecedorModalOpen(true);
  }

  const [financeiroFornecedor, setFinanceiroFornecedor] =
    useState<Fornecedor | null>(null);

  ////////////////////////////////////////////////////////////
  // FILTER
  ////////////////////////////////////////////////////////////

  const filtered = useMemo(() => {
    if (!search.trim()) {
      return fornecedores;
    }

    // Sem acentos, em qualquer ordem de palavras; telefone casa só pelos dígitos.
    return fornecedores.filter((fornecedor) =>
      matchesSearch(search, [
        fornecedor.nome,
        fornecedor.sobrenome,
        fornecedor.telefone,
        fornecedor.estado,
      ]),
    );
  }, [fornecedores, search]);

  ////////////////////////////////////////////////////////////
  // LOADING
  ////////////////////////////////////////////////////////////

  if (loading) {
    return (
      <div
        className="
          py-16

          text-center
        "
      >
        Carregando fornecedores...
      </div>
    );
  }

  ////////////////////////////////////////////////////////////
  // RENDER
  ////////////////////////////////////////////////////////////

  return (
    <div className={ui.registry}>
      <div><div className={ui.registryHeader}><h2>Fornecedores <small>{filtered.length.toLocaleString("pt-BR")} registros</small></h2><NovoFornecedorCard compact/></div>
      <div className={ui.searchRow}><div className={ui.searchBox}><Search size={16} aria-hidden="true"/><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar fornecedor..." aria-label="Buscar fornecedor"/></div><FiltroSituacaoCadastro value={situacaoCadastro} onChange={setSituacaoCadastro} label="Situação dos fornecedores" inativos="Excluídos"/></div></div>
      <ul className={`${ui.supplierMobileList} lg:hidden`}>
        {filtered.map(fornecedor=><li key={fornecedor.id} className={ui.supplierMobileRow}><div><strong>{fornecedor.nome} {fornecedor.sobrenome}</strong>{fornecedor.ativo === false && <span className={ui.inactive}> · Excluído</span>}<p>{fornecedor.telefone || "Sem telefone"} · {fornecedor.estado || "UF não informada"}</p></div><div className={ui.supplierActions}><button type="button" onClick={()=>{setFornecedorSelecionado(fornecedor);setFornecedorModalOpen(true);}}><Building2 size={15} aria-hidden="true"/>Detalhes</button><button type="button" onClick={()=>setFinanceiroFornecedor(fornecedor)}><Landmark size={15} aria-hidden="true"/>Financeiro</button><CadastroBotoes nome={nomeCompleto(fornecedor)} ativo={fornecedor.ativo} onEditar={()=>abrirEdicao(fornecedor)} onSituacao={()=>setSituacaoDe(fornecedor)}/></div></li>)}
        {filtered.length === 0 && <li className="py-6 text-center text-sm text-[color:var(--muted)]">Nenhum fornecedor encontrado. Ajuste a busca ou a situação.</li>}
      </ul>
      {/* TABLE */}

      <div className="hidden lg:block overflow-x-auto">
        <table
          className="
            w-full

            min-w-[920px]
          "
        >
          <thead>
            <tr
              className="
    bg-slate-50/80

    border-b
    border-[color:rgba(15,23,42,0.04)]
  "
            >
              <th
                className="
      px-5
      py-3

      text-left

      text-[11px]

      uppercase

      tracking-[0.18em]

      font-medium

      text-[color:var(--muted-soft)]
    "
              >
                Fornecedor
              </th>

              <th
                className="
      px-5
      py-3

      text-left

      text-[11px]

      uppercase

      tracking-[0.18em]

      font-medium

      text-[color:var(--muted-soft)]
    "
              >
                UF
              </th>

              <th
                className="
      px-5
      py-3

      text-left

      text-[11px]

      uppercase

      tracking-[0.18em]

      font-medium

      text-[color:var(--muted-soft)]
    "
              >
                Fazendas
              </th>

              <th
                className="
      px-5
      py-3

      text-left

      text-[11px]

      uppercase

      tracking-[0.18em]

      font-medium

      text-[color:var(--muted-soft)]
    "
              >
                Compras
              </th>

              <th
                className="
      px-5
      py-3

      text-left

      text-[11px]

      uppercase

      tracking-[0.18em]

      font-medium

      text-[color:var(--muted-soft)]
    "
              >
                Alertas
              </th>

              <th
                className="
      px-5
      py-3

      text-left

      text-[11px]

      uppercase

      tracking-[0.18em]

      font-medium

      text-[color:var(--muted-soft)]
    "
              >
                Ações
              </th>
            </tr>
          </thead>

          <tbody>
            {filtered.map((fornecedor) => (
              <FornecedorRow
                key={fornecedor.id}
                fornecedor={fornecedor}
                onOpenFornecedor={(item) => {
                  setFornecedorSelecionado(item);
                  setFornecedorModalOpen(true);
                }}
                onOpenFinanceiro={(item) => {
                  setFinanceiroFornecedor(item);
                }}
                onEditar={abrirEdicao}
                onSituacao={setSituacaoDe}
              />
            ))}

            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={6}
                  className="
                    py-16

                    text-center

                    text-[color:var(--muted)]
                  "
                >
                  Nenhum fornecedor encontrado
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {situacaoDe && (
        <ExcluirCadastro tipo="FORNECEDOR" id={situacaoDe.id} nome={nomeCompleto(situacaoDe)} onClose={() => setSituacaoDe(null)} />
      )}
      <FornecedorModal
        key={editar ? "editar" : "detalhes"}
        iniciarEditando={editar}
        open={fornecedorModalOpen}
        fornecedor={fornecedorSelecionado}
        onClose={() => {
          setEditar(false);
          setFornecedorModalOpen(false);
          setFornecedorSelecionado(null);
        }}
      />

      {financeiroFornecedor && (
        <FornecedorFinanceiroModal
          open={Boolean(financeiroFornecedor)}
          fornecedorId={financeiroFornecedor.id}
          fornecedorNome={`${financeiroFornecedor.nome} ${
            financeiroFornecedor.sobrenome ?? ""
          }`}
          onClose={() => setFinanceiroFornecedor(null)}
        />
      )}
    </div>
  );
}
