import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import ts from "typescript";
import * as React from "react";

let harness;
let purchase;
const requests = [];
const invalidations = [];
const client = { id: "customer", nome: "Cliente" };
const clientStore = (selector) => selector({ clienteSelecionado: client });
clientStore.subscribe = () => () => {};
const stubs = Object.fromEntries(
  [
    "FornecedorSelect",
    "FazendaSelect",
    "FazendaForm",
    "ClienteSelect",
    "RomaneioShareActions",
  ].map((name) => [name, function Component() {}]),
);
const loaded = new Map();
function load(relative) {
  const filename = path.resolve(relative);
  if (loaded.has(filename)) return loaded.get(filename);
  const mod = new Module(filename);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = mod.require.bind(mod);
  mod.require = (id) => {
    if (id === "react")
      return {
        ...React,
        useState: (initial) => harness.state(initial),
        useRef: (initial) => harness.state({ current: initial })[0],
        useMemo: (fn) => fn(),
        useCallback: (fn) => fn,
        useEffect: (fn, deps) => harness.effect(fn, deps),
      };
    if (id === "framer-motion")
      return {
        motion: { div: "div", button: "button" },
        AnimatePresence: "div",
      };
    if (id.endsWith("useClienteStore")) return { useClienteStore: clientStore };
    if (id.endsWith("useFornecedorStore"))
      return {
        useFornecedorStore: (selector) =>
          selector({
            fornecedorSelecionado: { id: "supplier" },
            fazendaSelecionada: { id: "farm" },
          }),
      };
    if (id.endsWith("useFornecedores"))
      return {
        useFazendasFornecedor: () => ({ createFazenda() {}, creating: false }),
      };
    if (id.endsWith("useCompras"))
      return {
        useCompra: () => ({ data: purchase, isLoading: false }),
        useCompras: () => ({
          updateCompra: async (payload) => {
            requests.push(payload);
          },
          createCompra: async (payload) => {
            requests.push(payload);
            return { id: "created" };
          },
        }),
      };
    if (id.endsWith("useVendas") && !relative.endsWith("useVendas.ts"))
      return {
        useVendaMutations: () => ({
          creating: false,
          updating: false,
          updateVenda: async (payload) => {
            requests.push(payload);
            return { id: "sale" };
          },
          createVenda: async (payload) => {
            requests.push(payload);
            return { id: "sale" };
          },
        }),
      };
    if (id === "@tanstack/react-query")
      return {
        useQueryClient: () => ({
          invalidateQueries: async ({ queryKey }) =>
            invalidations.push(queryKey),
        }),
        useQuery: () => ({ data: [] }),
        useMutation: (options) => ({
          mutateAsync: async (payload) => options.onSuccess?.({}, payload),
        }),
      };
    if (id === "@/core/http/api")
      return { api: { get: async () => ({ data: { data: [] } }) } };
    for (const name of Object.keys(stubs))
      if (id.endsWith("/" + name)) return { [name]: stubs[name] };
    if (id.startsWith("@/") || id.startsWith(".")) {
      const target = id.startsWith("@/")
        ? path.resolve("src", id.slice(2))
        : path.resolve(path.dirname(filename), id);
      for (const ext of [".ts", ".tsx"])
        if (fs.existsSync(target + ext)) return load(target + ext);
    }
    return original(id);
  };
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
  loaded.set(filename, mod.exports);
  return mod.exports;
}
function mount(component, props) {
  const slots = [];
  let cursor = 0;
  let effects = [];
  const instance = {
    state(initial) {
      const i = cursor++;
      if (!(i in slots))
        slots[i] = typeof initial === "function" ? initial() : initial;
      return [
        slots[i],
        (value) => {
          slots[i] = typeof value === "function" ? value(slots[i]) : value;
        },
      ];
    },
    effect(fn, deps) {
      const i = cursor++;
      const previous = slots[i];
      if (
        !previous ||
        !deps ||
        deps.some((value, index) => value !== previous[index])
      ) {
        slots[i] = deps;
        effects.push(fn);
      }
    },
    render() {
      cursor = 0;
      effects = [];
      harness = instance;
      const tree = component(props);
      for (const effect of effects) effect();
      return tree;
    },
  };
  return instance;
}
function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object") return [];
  return [value, ...nodes(value.props?.children)];
}
function text(value) {
  if (Array.isArray(value)) return value.map(text).join(" ");
  if (!value || typeof value === "boolean") return "";
  return typeof value === "object"
    ? text(value.props?.children)
    : String(value);
}
const { apiDecimalToInput, parseDecimalInput } = load(
  "src/shared/utils/decimal-input.ts",
);
const { ConfirmacaoComercial: Confirmation } = load(
  "src/shared/types/commercial-confirmation.ts",
);
const { CommercialConfirmation } = load(
  "src/shared/components/CommercialConfirmation.tsx",
);
const { CompraForm } = load("src/modules/compras/components/CompraForm.tsx");
const { CompraEditModal } = load(
  "src/modules/compras/components/CompraEditModal.tsx",
);
const { NovaVendaCard } = load(
  "src/modules/vendas/components/NovaVendaCard.tsx",
);
globalThis.window = { setTimeout: () => 1, clearTimeout() {} };

for (const [source, expected] of [
  [1.234, 1.234],
  [1000.75, 1000.75],
  ["1.234", 1.234],
  ["1234.56", 1234.56],
  ["0", 0],
  [1e-7, 1e-7],
  ["1e-7", 1e-7],
]) {
  test(`API decimal roundtrip ${source}`, () =>
    assert.equal(parseDecimalInput(apiDecimalToInput(source)), expected));
}
for (const [source, expected] of [
  ["1.234,56", 1234.56],
  ["1000,75", 1000.75],
  ["1.234", 1234],
  ["18500", 18500],
  ["18.500", 18500],
  ["18.500,75", 18500.75],
  ["0,005", 0.005],
]) {
  test(`operator decimal ${source}`, () =>
    assert.equal(parseDecimalInput(source), expected));
}
test("rejects invalid/nonfinite input without turning it into zero", () => {
  for (const source of [
    "",
    "1000.75",
    "18500.75",
    "Infinity",
    "NaN",
    "1.2.3",
    "12.34,56",
    "1,2,3",
    "abc",
  ])
    assert.ok(Number.isNaN(parseDecimalInput(source)));
});
const values = {
  fornecedorId: "supplier",
  fazendaFornecedorId: "farm",
  safra: "",
  dataCompra: "2026-12-10",
  modeloCaminhao: "TRUCK",
  placa: "ABC1234",
  kgBruto: "10024",
  quantidadeFrutas: "1000",
  tipoDesconto: "AUTOMATICO_MODELO",
  descontoPercentualAplicado: "",
  descontoKgManual: "",
  precoKg: "200",
  despesas: "0",
  icmsOutros: "0",
  controleInterno: false,
  qualidadeFruta: "",
  cargueiro: "",
  motoristaNome: "",
  motoristaTelefone: "",
  valorTotalManual: "1700000",
  editarValorFinal: true,
  valorTotalAnterior: 17000,
  caminhoes: "1",
  observacoes: "Nota",
};
function renderPurchase(overrides, mode = "edit") {
  return mount(CompraForm, {
    mode,
    values: { ...values, ...overrides },
    loading: false,
    submitLabel: "Salvar",
    onChange() {},
    onSubmit: async (payload) => requests.push(payload),
  }).render();
}
test("purchase metadata payload preserves fractional bases and does not impose a recomputed total", async () => {
  requests.length = 0;
  const tree = renderPurchase({
    kgBruto: "1000,75",
    tipoDesconto: "MANUAL_KG",
    descontoKgManual: "100,25",
  });
  await nodes(tree)
    .find((n) => n.type === "button" && text(n) === "Salvar")
    .props.onClick();
  assert.equal(requests[0].kgBruto, 1000.75);
  assert.equal(requests[0].descontoKgManual, 100.25);
  assert.equal(requests[0].valorTotal, undefined);
  const result = nodes(tree).find((n) => n.props?.label === "Valor Final");
  assert.equal(result.props.value, 17000);
});
test("purchase preflight keeps existing two-place automatic discount", () => {
  const tree = renderPurchase({}, "create");
  assert.equal(
    nodes(tree).find(
      (n) => n.props?.label === "Peso Líquido" && n.props?.suffix === "kg",
    ).props.value,
    8823.52,
  );
});
test("purchase NEGOCIAR sends explicit value; MANTER and RECALCULAR omit override", async () => {
  for (const confirmation of Object.values(Confirmation)) {
    requests.length = 0;
    const tree = renderPurchase({ confirmacaoComercial: confirmation });
    await nodes(tree)
      .find((n) => n.type === "button" && text(n) === "Salvar")
      .props.onClick();
    assert.equal(requests[0].confirmacaoComercial, confirmation);
    assert.equal(
      requests[0].valorTotal,
      confirmation === Confirmation.NEGOCIAR ? 17000 : undefined,
    );
  }
});
test("purchase API hydration explicitly localizes weight without magnitude change", () => {
  purchase = {
    revisao: 0,
    updatedAt: "2026-12-10T12:00:00.000Z",
    transacoes: [
      { id: "title", revisao: 0, updatedAt: "2026-12-10T12:00:00.000Z" },
    ],
    ...values,
    id: "purchase",
    kgBruto: 1.234,
    precoKg: "2.00",
    despesas: "0",
    valorTotal: "17000.00",
  };
  const tree = mount(CompraEditModal, {
    compraId: "purchase",
    open: true,
    onClose() {},
  }).render();
  const initial = nodes(tree).find((n) => n.props?.initialValues)?.props
    .initialValues;
  assert.equal(initial.kgBruto, "1,234");
  assert.equal(parseDecimalInput(initial.kgBruto), 1.234);
  assert.equal(initial.valorTotalAnterior, 17000);
});
const originalSale = {
  revisao: 0,
  updatedAt: "2026-12-10T12:00:00.000Z",
  transacoes: [
    { id: "title", revisao: 0, updatedAt: "2026-12-10T12:00:00.000Z" },
  ],
  id: "sale",
  clienteId: "customer",
  numeroPedido: "1",
  numeroRomaneio: "1",
  dataVenda: "2026-12-10",
  pesoBruto: 1000.75,
  pesoDesconto: 100.25,
  pesoLiquido: 900.5,
  quantidadeFrutas: 100,
  precoMelancia: "2.00",
  freteTotal: "100.00",
  valorMelancia: "1750.00",
  valorTotal: "1650.00",
};
test("sale edit preserves fractional hydration and metadata submission", async () => {
  requests.length = 0;
  const instance = mount(NovaVendaCard, { mode: "edit", venda: originalSale });
  instance.render();
  let tree = instance.render();
  assert.ok(
    nodes(tree).some((n) => n.type === "input" && n.props.value === "1.000,75"),
  );
  assert.ok(
    nodes(tree).some((n) => n.type === "input" && n.props.value === "100,25"),
  );
  nodes(tree)
    .find(
      (n) =>
        n.type === "textarea" &&
        String(n.props.className).includes("input-base"),
    )
    .props.onChange({ target: { value: "Somente observação" } });
  tree = instance.render();
  nodes(tree)
    .find((n) => n.type === "button" && text(n).includes("Finalizar venda"))
    .props.onClick();
  await new Promise(setImmediate);
  assert.equal(requests[0].payload.pesoBruto, 1000.75);
  assert.equal(requests[0].payload.pesoDesconto, 100.25);
  assert.equal(requests[0].payload.valorMelancia, undefined);
  assert.equal(requests[0].payload.valorTotal, undefined);
  assert.equal(requests[0].payload.observacoes, "Somente observação");
});
test("sale base edit requires confirmation and sends explicit RECALCULAR", async () => {
  requests.length = 0;
  const instance = mount(NovaVendaCard, { mode: "edit", venda: originalSale });
  instance.render();
  let tree = instance.render();
  nodes(tree)
    .find((n) => n.type === "input" && n.props.value === "1.000,75")
    .props.onChange({ target: { value: "1.234,56" } });
  tree = instance.render();
  nodes(tree)
    .find((n) => n.type === "button" && text(n).includes("Finalizar venda"))
    .props.onClick();
  await new Promise(setImmediate);
  assert.equal(requests.length, 0);
  tree = instance.render();
  nodes(tree)
    .find((n) => n.type === CommercialConfirmation)
    .props.onChange(Confirmation.RECALCULAR);
  tree = instance.render();
  nodes(tree)
    .find((n) => n.type === "button" && text(n).includes("Finalizar venda"))
    .props.onClick();
  await new Promise(setImmediate);
  assert.equal(requests[0].payload.pesoBruto, 1234.56);
  assert.equal(
    requests[0].payload.confirmacaoComercial,
    Confirmation.RECALCULAR,
  );
});
test("confirmation UI exposes valid intentions without arbitrary string coercion", () => {
  let value;
  const onChange = (selected) => {
    value = selected;
  };
  // Edicao: quatro opcoes distintas (sem alteracao, manter, recalcular, negociar).
  const tree = CommercialConfirmation({ label: "Mercadoria", onChange });
  const radios = nodes(tree).filter(
    (n) => n.type === "button" && n.props.role === "radio",
  );
  assert.equal(radios.length, 4);
  const expected = [
    undefined,
    Confirmation.MANTER,
    Confirmation.RECALCULAR,
    Confirmation.NEGOCIAR,
  ];
  radios.forEach((radio, index) => {
    value = "pendente";
    radio.props.onClick();
    assert.equal(value, expected[index]);
  });
  assert.ok(
    Object.values(Confirmation).every((confirmation) =>
      expected.includes(confirmation),
    ),
  );
  // Criacao: uma unica opcao compacta; so "negociar" ou calculo padrao.
  const creation = CommercialConfirmation({
    label: "mercadoria",
    onChange,
    creation: true,
  });
  const box = nodes(creation).find(
    (n) => n.type === "input" && n.props.type === "checkbox",
  );
  box.props.onChange({ target: { checked: true } });
  assert.equal(value, Confirmation.NEGOCIAR);
  box.props.onChange({ target: { checked: false } });
  assert.equal(value, undefined);
});
test("sale mutations invalidate directly affected reports and party totals", async () => {
  invalidations.length = 0;
  const { useVendaMutations } = load("src/modules/vendas/hooks/useVendas.ts");
  await useVendaMutations().updateVenda({ id: "sale", payload: {} });
  for (const key of [
    "vendas-relatorio",
    "relatorio-producao",
    "cliente-historico",
    "cliente-resumo",
    "financeiro-resumo",
    "estoque-resumo",
  ]) {
    assert.ok(
      invalidations.some((entry) => entry[0] === key),
      key,
    );
  }
});

test("human pt-BR and API canonical decimals keep distinct meanings, with optional zero explicit", () => {
  const { parseOptionalDecimalInput, formatWeightBR } = load(
    "src/shared/utils/decimal-input.ts",
  );
  assert.equal(parseDecimalInput("18.500"), 18500);
  assert.equal(parseDecimalInput("1.234"), 1234);
  assert.equal(parseDecimalInput(apiDecimalToInput(1.234)), 1.234);
  assert.equal(parseDecimalInput(apiDecimalToInput(1000.75)), 1000.75);
  assert.equal(parseDecimalInput("1,234"), 1.234);
  assert.ok(Number.isNaN(parseDecimalInput("")));
  assert.equal(parseOptionalDecimalInput(""), 0);
  assert.equal(parseOptionalDecimalInput("0"), 0);
  assert.equal(formatWeightBR(1000.75), "1.000,75");
});

test("purchase revision invalidates only real base changes for all three intentions", () => {
  purchase = {
    revisao: 0,
    updatedAt: "2026-12-10T12:00:00.000Z",
    transacoes: [
      { id: "title", revisao: 0, updatedAt: "2026-12-10T12:00:00.000Z" },
    ],
    ...values,
    id: "revision-purchase",
    kgBruto: 10024,
    precoKg: "2.00",
    despesas: "0",
    valorTotal: "17000.00",
  };
  const modal = mount(CompraEditModal, {
    compraId: purchase.id,
    open: true,
    onClose() {},
  }).render();
  const child = nodes(modal).find((node) => node.props?.initialValues);
  for (const intent of Object.values(Confirmation)) {
    const editor = mount(child.type, child.props);
    let tree = editor.render();
    nodes(tree)
      .find((node) => node.type === CompraForm)
      .props.onChange("confirmacaoComercial", intent);
    tree = editor.render();
    nodes(tree)
      .find((node) => node.type === CompraForm)
      .props.onChange("kgBruto", "10.024");
    tree = editor.render();
    assert.equal(
      nodes(tree).find((node) => node.type === CompraForm).props.values
        .confirmacaoComercial,
      intent,
    );
    nodes(tree)
      .find((node) => node.type === CompraForm)
      .props.onChange("observacoes", "Metadados");
    tree = editor.render();
    assert.equal(
      nodes(tree).find((node) => node.type === CompraForm).props.values
        .confirmacaoComercial,
      intent,
    );
    nodes(tree)
      .find((node) => node.type === CompraForm)
      .props.onChange("kgBruto", "10.025");
    tree = editor.render();
    assert.equal(
      nodes(tree).find((node) => node.type === CompraForm).props.values
        .confirmacaoComercial,
      undefined,
    );
  }
});

test("sale confirmation expires on each recognized base change, not equivalent text or metadata", () => {
  for (const intent of Object.values(Confirmation)) {
    for (const [oldValue, nextValue] of [
      ["1.000,75", "1001,75"],
      ["100,25", "101,25"],
      ["2,00", "3,00"],
      ["100,00", "101,00"],
      ["100", "101"],
    ]) {
      const editor = mount(NovaVendaCard, {
        mode: "edit",
        venda: originalSale,
      });
      editor.render();
      let tree = editor.render();
      nodes(tree)
        .find((node) => node.type === CommercialConfirmation)
        .props.onChange(intent);
      tree = editor.render();
      nodes(tree)
        .find((node) => node.type === "input" && node.props.value === oldValue)
        .props.onChange({ target: { value: nextValue } });
      tree = editor.render();
      assert.equal(
        nodes(tree).find((node) => node.type === CommercialConfirmation).props
          .value,
        undefined,
        oldValue,
      );
    }
    const editor = mount(NovaVendaCard, { mode: "edit", venda: originalSale });
    editor.render();
    let tree = editor.render();
    nodes(tree)
      .find((node) => node.type === CommercialConfirmation)
      .props.onChange(intent);
    tree = editor.render();
    nodes(tree)
      .find((node) => node.type === "input" && node.props.value === "1.000,75")
      .props.onChange({ target: { value: "1000,75" } });
    tree = editor.render();
    assert.equal(
      nodes(tree).find((node) => node.type === CommercialConfirmation).props
        .value,
      intent,
    );
    nodes(tree)
      .find((node) => node.type === "textarea")
      .props.onChange({ target: { value: "Nota" } });
    tree = editor.render();
    assert.equal(
      nodes(tree).find((node) => node.type === CommercialConfirmation).props
        .value,
      intent,
    );
  }
});

test("purchase synchronous submission lock prevents two immediate calls and releases after failure", async () => {
  let calls = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const editor = mount(CompraForm, {
    mode: "edit",
    values,
    loading: false,
    submitLabel: "Salvar",
    onChange() {},
    onSubmit: async () => {
      calls++;
      await gate;
      throw new Error("Sintético");
    },
  });
  const handler = nodes(editor.render()).find(
    (node) => node.type === "button" && text(node) === "Salvar",
  ).props.onClick;
  const first = handler();
  const rejected = first.catch((error) => error.message);
  await handler();
  assert.equal(calls, 1);
  release();
  assert.equal(await rejected, "Sintético");
  await handler().catch(() => {});
  assert.equal(calls, 2);
});

test("sale synchronous lock prevents two immediate requests", async () => {
  requests.length = 0;
  const editor = mount(NovaVendaCard, { mode: "edit", venda: originalSale });
  editor.render();
  const tree = editor.render();
  const handler = nodes(tree).find(
    (node) => node.type === "button" && text(node).includes("Finalizar venda"),
  ).props.onClick;
  handler();
  handler();
  await new Promise(setImmediate);
  assert.equal(requests.length, 1);
});

test("fruit counts preserve typed fractions for validation instead of silently turning them into integers", () => {
  let received;
  const form = mount(CompraForm, {
    mode: "edit",
    values,
    loading: false,
    submitLabel: "Salvar",
    onChange: (field, value) => {
      received = [field, value];
    },
    onSubmit() {},
  });
  const field = nodes(form.render()).find(
    (node) => node.props?.label === "Qtd. Frutas",
  );
  const input = nodes(mount(field.type, field.props).render()).find(
    (node) => node.type === "input",
  );
  input.props.onChange({ target: { value: "1,5" } });
  assert.deepEqual(received, ["quantidadeFrutas", "1,5"]);
  const invalid = mount(CompraForm, {
    mode: "edit",
    values: { ...values, quantidadeFrutas: received[1] },
    loading: false,
    submitLabel: "Salvar",
    onChange() {},
    onSubmit() {},
  });
  assert.equal(
    nodes(invalid.render()).find(
      (node) => node.type === "button" && text(node) === "Salvar",
    ).props.disabled,
    true,
  );
});

test("money masks reject invalid paste instead of silently creating another amount", () => {
  const { moneyInputDigits, parseMoneyInput, normalizeMoneyInput } = load(
    "src/shared/utils/money-input.ts",
  );
  assert.equal(parseMoneyInput("123456"), 1234.56);
  assert.equal(parseMoneyInput("1.234,56"), 1234.56);
  assert.equal(parseMoneyInput(""), 0);
  for (const input of ["abc123", "-1,00", "1.23", "1,234", "R$ 10,00", "1e3"]) {
    assert.equal(moneyInputDigits(input), null, input);
    assert.ok(Number.isNaN(parseMoneyInput(input)), input);
    assert.equal(normalizeMoneyInput(input), input);
  }
});

test("06IJ.1 purchase payload matches grouped display exactly", async () => {
  requests.length = 0;
  const mask = load("src/shared/utils/weight-input.ts");
  const tree = renderPurchase({
    kgBruto: mask.maskWeight("14552,6").value,
    quantidadeFrutas: mask.maskInteger("1800").value,
    tipoDesconto: "MANUAL_KG",
    descontoKgManual: "0",
  });
  await nodes(tree)
    .find((n) => n.type === "button" && text(n) === "Salvar")
    .props.onClick();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].kgBruto, 14552.6);
  assert.equal(requests[0].quantidadeFrutas, 1800);
});
for (const raw of ["12,5", "12.5", "-1500", "12abc34", "1,2,3", ""])
  test(
    "06IJ.1 purchase refuses invalid fruit payload " + JSON.stringify(raw),
    async () => {
      requests.length = 0;
      const mask = load("src/shared/utils/weight-input.ts");
      const tree = renderPurchase({
        quantidadeFrutas: mask.maskInteger(raw).value,
      });
      const submit = nodes(tree).find(
        (n) => n.type === "button" && text(n) === "Salvar",
      );
      assert.equal(submit.props.disabled, true);
      await submit.props.onClick();
      assert.equal(requests.length, 0);
    },
  );
for (const raw of ["-1500", "12abc34", "1,2,3", "18500.75", ""])
  test(
    "06IJ.1 sale refuses invalid weight payload " + JSON.stringify(raw),
    async () => {
      requests.length = 0;
      const instance = mount(NovaVendaCard, {
        mode: "edit",
        venda: originalSale,
      });
      instance.render();
      let tree = instance.render();
      nodes(tree)
        .find(
          (n) => n.type === "input" && n.props["aria-label"] === "Peso bruto",
        )
        .props.onChange({
          target: { value: raw, selectionStart: raw.length },
          nativeEvent: { inputType: "insertFromPaste", data: null },
        });
      tree = instance.render();
      nodes(tree)
        .find((n) => n.type === CommercialConfirmation)
        .props.onChange(Confirmation.RECALCULAR);
      tree = instance.render();
      await nodes(tree)
        .find((n) => n.type === "button" && text(n).includes("Finalizar venda"))
        .props.onClick();
      assert.equal(requests.length, 0);
    },
  );
test("06IJ.1 sale payload matches fractional display and integer count", async () => {
  requests.length = 0;
  const instance = mount(NovaVendaCard, { mode: "edit", venda: originalSale });
  instance.render();
  let tree = instance.render();
  for (const [label, value] of [
    ["Peso bruto", "14.552,6"],
    ["Quantidade de frutas vendidas", "1.800"],
  ]) {
    nodes(tree)
      .find((n) => n.type === "input" && n.props["aria-label"] === label)
      .props.onChange({
        target: { value, selectionStart: value.length },
        nativeEvent: { inputType: "insertFromPaste", data: null },
      });
    tree = instance.render();
  }
  nodes(tree)
    .find((n) => n.type === CommercialConfirmation)
    .props.onChange(Confirmation.RECALCULAR);
  tree = instance.render();
  await nodes(tree)
    .find((n) => n.type === "button" && text(n).includes("Finalizar venda"))
    .props.onClick();
  await new Promise(setImmediate);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].payload.pesoBruto, 14552.6);
  assert.equal(requests[0].payload.quantidadeFrutas, 1800);
});
test("06IJ.1 integrated sale rejects ambiguous weight and fractional fruit input", () => {
  const m = load("src/modules/compras/initial-sale.ts");
  for (const override of [
    { pesoBruto: "18500.75" },
    { quantidadeFrutas: "12,5" },
    { quantidadeFrutas: "12.5" },
    { pesoDesconto: "-1" },
  ]) {
    const draft = {
      ...m.emptyInitialSale,
      ativa: true,
      clienteId: "client",
      pesoBruto: "1.800",
      quantidadeFrutas: "100",
      preco: "2,00",
      ...override,
    };
    assert.ok(m.initialSalePending(draft, 20000).length > 0);
  }
  const result = m.initialSaleTotals({
    ...m.emptyInitialSale,
    pesoBruto: "1.000,75",
    quantidadeFrutas: "1.800",
    preco: "2,00",
  });
  assert.equal(result.pesoBruto, 1000.75);
  assert.equal(result.frutas, 1800);
});

test("06IJ.1 zero ICMS alone leaves additional information collapsed; collapsing preserves notes", () => {
  const instance = mount(NovaVendaCard, { mode: "edit", venda: originalSale });
  instance.render();
  let tree = instance.render();
  const find = () =>
    nodes(instance.render()).find(
      (n) => n.type === "details" && text(n).includes("Informações adicionais"),
    );
  assert.equal(find().props.open, false);
  find().props.onToggle({ currentTarget: { open: true } });
  tree = instance.render();
  nodes(tree)
    .find((n) => n.type === "textarea")
    .props.onChange({ target: { value: "Nota histórica preservada" } });
  find().props.onToggle({ currentTarget: { open: false } });
  tree = instance.render();
  assert.equal(find().props.open, false);
  assert.equal(
    nodes(tree).find((n) => n.type === "textarea").props.value,
    "Nota histórica preservada",
  );
});

test('06IJ.1 purchase editor input never removes a fruit fraction before payload validation',async()=>{requests.length=0;const draft={...values};const editor=mount(CompraForm,{mode:'edit',values:draft,loading:false,submitLabel:'Salvar',onChange:(field,next)=>{draft[field]=next},onSubmit:async payload=>requests.push(payload)});let tree=editor.render();const field=nodes(tree).find(n=>n.props?.onChange&&typeof n.props.label==='string'&&n.props.label.toLowerCase().includes('frutas'));assert.ok(field);const input=field.type(field.props);input.props.onChange({target:{value:'12,5',selectionStart:4},nativeEvent:{inputType:'insertFromPaste',data:null}});assert.equal(draft.quantidadeFrutas,'12,5');tree=editor.render();const invalid=nodes(tree).find(n=>n.props?.onChange&&typeof n.props.label==='string'&&n.props.label.toLowerCase().includes('frutas'));assert.equal(invalid.type(invalid.props).props['aria-invalid'],true);const submit=nodes(tree).find(n=>n.type==='button'&&text(n)==='Salvar');assert.equal(submit.props.disabled,true);await submit.props.onClick();assert.equal(requests.length,0)});
