import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";

const src = (file) => fs.readFileSync(`src/${file}`, "utf8");
let get = async () => { throw new Error("consulta inesperada"); };
function load(relative) {
  const file = path.resolve(relative);
  const mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod.require = (id) => {
    assert.equal(id, "@/core/http/api", `dependência inesperada: ${id}`);
    return { api: { get: (...a) => get(...a) } };
  };
  mod._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, file);
  return mod.exports;
}
const servico = load("src/modules/comprovantes/comprovantes.service.ts");
const comprovante = (extra = {}) => ({
  pagamentoId: "p1", numero: "PAG-AAAA-BBBB-CCCC", natureza: "PAGAMENTO", titulo: "COMPROVANTE DE PAGAMENTO", situacao: "VALIDO", quitacao: "PARCIAL",
  contraparte: { id: "f", tipo: "FORNECEDOR", nome: "João", telefone: null }, referencia: "Compra · Folha 1", valor: "10.00", formaPagamento: "PIX",
  efetuadoEm: "2026-12-29T17:35:00.000Z", possuiObservacoes: true, operacao: null, estorno: null, ...extra,
});
const { arquivoDoComprovante: arquivo } = servico;

test("o endereço do PDF leva só o lançamento e escolhas de apresentação, nunca valores da tela", () => {
  assert.deepEqual(arquivo(comprovante()), { url: "/financeiro/comprovantes/p1/pdf", filename: "HMN-COMPROVANTE-PAG-AAAA-BBBB-CCCC.pdf", title: "Comprovante de pagamento PAG-AAAA-BBBB-CCCC" });
  const operacao = { numero: "PAG-1111-2222-3333", quantidade: 3, valor: "30.00", situacao: "VALIDO" };
  const a = arquivo(comprovante({ operacao }), "OPERACAO", true);
  assert.equal(a.url, "/financeiro/comprovantes/p1/pdf?escopo=OPERACAO&observacoes=sim");
  assert.equal(a.filename, "HMN-COMPROVANTE-PAG-1111-2222-3333.pdf");
});

test("observação só entra no documento por escolha do usuário", () => {
  assert.doesNotMatch(arquivo(comprovante()).url, /observacoes/);
  assert.match(src("modules/comprovantes/ComprovanteModal.tsx"), /\[observacoes, setObservacoes\] = useState\(false\)/);
});

test("sem vínculo gravado não há operação; estorno aponta para o próprio documento", () => {
  assert.equal(arquivo(comprovante(), "OPERACAO").url, "/financeiro/comprovantes/p1/pdf");
  assert.equal(arquivo(comprovante(), "ESTORNO").url, "/financeiro/comprovantes/p1/pdf");
  const estornado = comprovante({ situacao: "ESTORNADO", estorno: { numero: "EST-9999-8888-7777", efetuadoEm: "2026-12-30T10:00:00.000Z" } });
  assert.match(arquivo(estornado).filename, /-ESTORNADO\.pdf$/);
  assert.deepEqual(arquivo(estornado, "ESTORNO"), { url: "/financeiro/comprovantes/p1/estorno/pdf", filename: "HMN-COMPROVANTE-EST-9999-8888-7777.pdf", title: "Comprovante de estorno EST-9999-8888-7777" });
});

test("só oferece comprovante com o lançamento confirmado pelo backend", () => {
  assert.equal(servico.pagamentoRegistradoId({ pagamentoRegistrado: { id: "p9" } }), "p9");
  for (const v of [null, undefined, "x", {}, { pagamentoRegistrado: null }, { pagamentoRegistrado: { id: 3 } }]) assert.equal(servico.pagamentoRegistradoId(v), null);
});

test("a consulta usa somente leitura", async () => {
  const chamadas = [];
  get = async (url) => { chamadas.push(url); return { data: { data: comprovante() } }; };
  assert.equal((await servico.obterComprovante("p1")).numero, "PAG-AAAA-BBBB-CCCC");
  assert.deepEqual(chamadas, ["/financeiro/comprovantes/p1"]);
  for (const f of fs.readdirSync("src/modules/comprovantes")) assert.doesNotMatch(src(`modules/comprovantes/${f}`), /api\.(post|put|patch|delete)|\bany\b/, f);
});

test("nada é compartilhado, baixado ou aberto sem toque: a preparação só busca o arquivo", () => {
  const s = src("modules/comprovantes/ComprovanteRegistrado.tsx");
  assert.match(s, /preparePdfFile/);
  assert.doesNotMatch(s, /sharePdfFile|download\(|navigator|openWhatsapp|useEffect/);
});

test("todas as telas de registro e de histórico oferecem o comprovante", () => {
  for (const f of ["registro-pagamentos/PagamentoPanel", "registro-pagamentos/PagamentoCargasModal", "cargas/PaymentDialog", "clientes/components/ClienteFinanceiroModal", "acordos/AcordosPanel"])
    assert.match(src(`modules/${f}.tsx`), /<ComprovanteRegistrado/, f);
  for (const f of ["registro-pagamentos/PagamentoPanel", "cargas/PaymentDialog", "cargas/CargaDetailPage", "acordos/AcordosPanel", "estorno-pagamentos/HistoricoPagamentos", "estorno-pagamentos/EstornoPagamentoModal", "vendas/components/financeiro/FinanceiroDetalhes", "fornecedores/components/FornecedorFinanceiroModal", "clientes/components/ClienteModal", "clientes/components/ClienteVendaCard"])
    assert.match(src(`modules/${f}.tsx`), /<BotaoComprovante/, f);
  assert.match(src("modules/gestao/GerenciarOperacao.tsx"), /<PagamentosDoTitulo/);
});

test("o documento abre acima de todas as janelas e nunca mostra o arquivo anterior", () => {
  const camadas = (f) => [...src(f).matchAll(/z-\[(\d+)\]/g)].map((m) => Number(m[1]));
  const modal = camadas("shared/components/RomaneioModal.tsx")[0];
  for (const f of ["modules/clientes/components/ClienteFinanceiroModal.tsx", "modules/clientes/components/ClienteModal.tsx", "modules/gestao/gestao-base.tsx", "modules/registro-pagamentos/PagamentoCargasModal.tsx"]) assert.ok(modal > Math.max(...camadas(f)), f);
  assert.match(src("shared/components/RomaneioModal.tsx"), /atual\.origem !== origem/);
});

test("download e compartilhamento do comprovante conferem a situação antes de liberar o arquivo", () => {
  const acoes = src("shared/components/RomaneioShareActions.tsx");
  const [compartilhar, baixar] = [acoes.slice(acoes.indexOf("async function handleShare"), acoes.indexOf("async function handleDownload")), acoes.slice(acoes.indexOf("async function handleDownload"), acoes.indexOf("function handleWhatsapp"))];
  assert.ok(compartilhar.indexOf("await liberado()") > 0 && compartilhar.indexOf("await liberado()") < compartilhar.indexOf("await sharePdfFile"));
  assert.ok(baixar.indexOf("await liberado()") > 0 && baixar.indexOf("await liberado()") < baixar.indexOf("await download("));
  assert.match(acoes, /if \(!verificar\) return true;/);
  for (const f of ["ComprovanteModal", "ComprovanteRegistrado"]) assert.match(src(`modules/comprovantes/${f}.tsx`), /verificar=\{verificar\}/, f);
});

test("romaneios continuam sem conferência nem revisão", () => {
  const usos = fs.readdirSync("src", { recursive: true }).filter((f) => f.endsWith(".tsx") && !f.startsWith("modules/comprovantes") && !f.startsWith("shared/components/Romaneio"));
  for (const f of usos) assert.doesNotMatch(src(f), /verificar=\{|revisao=\{/, f);
});

test("o aviso distingue estorno de outras alterações", () => {
  const base = comprovante({ versao: "a", estorno: null, operacao: null });
  const estorno = { numero: "EST-1", efetuadoEm: "2026-12-30T10:00:00.000Z" };
  assert.match(servico.mudancaDoComprovante(base, { ...base, estorno }), /^Este lançamento foi estornado.*PDF anterior foi descartado/);
  const operacao = { numero: "PAG-1", quantidade: 2, valor: "10.00", situacao: "VALIDO" };
  assert.match(servico.mudancaDoComprovante({ ...base, operacao }, { ...base, operacao: { ...operacao, situacao: "ESTORNADO" } }), /cargas desta operação/);
  assert.match(servico.mudancaDoComprovante({ ...base, operacao }, { ...base, operacao: { ...operacao, valor: "4.00" } }), /cargas desta operação/);
  assert.match(servico.mudancaDoComprovante(base, { ...base, referencia: "Folha 2" }), /dados deste lançamento foram atualizados/);
});

test("as telas de pagamento oferecem somente as formas que o banco aceita", () => {
  const aceitas = ["BOLETO", "CHEQUE", "DINHEIRO", "PIX", "TRANSFERENCIA"];
  const lista = src("shared/utils/formas-pagamento.ts").match(/FORMAS_PAGAMENTO = \[([^\]]+)\]/)[1];
  assert.deepEqual([...lista.matchAll(/"(\w+)"/g)].map((m) => m[1]).sort(), aceitas);
  for (const f of fs.readdirSync("src", { recursive: true }).filter((f) => /\.tsx?$/.test(f) && f !== "shared/utils/enum-label.ts"))
    assert.doesNotMatch(src(f), /"(CARTAO|PROMISSORIA|OUTRO)"/, f);
});
