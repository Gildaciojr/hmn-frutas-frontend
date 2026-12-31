import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));

test("navegação usa somente rotas existentes e o mecanismo setMode de /select-mode", () => {
  const nav = read("src/ui/layout/AppNavigation.tsx");
  for (const route of ["/dashboard", "/financeiro", "/relatorios"]) {
    assert.match(nav, new RegExp(`"${route}"`));
  }
  assert.match(nav, /setMode\(target\)/);
  assert.match(nav, /router\.push\("\/dashboard"\)/);
  assert.equal(exists("app/dashboard/page.tsx") && exists("app/financeiro/page.tsx") && exists("app/relatorios/page.tsx") && exists("app/select-mode/page.tsx"), true);
  // L05 adds the two carga routes; 06IJ.2 adds the two management areas opened from Mais; 06IJ.6 adds Registro de Pagamentos. 06IJ.18 adds the Central de Comprovantes.
  const pages = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (entry.isDirectory()) walk(path.join(dir, entry.name));
      else if (/^page\.(t|j)sx?$/.test(entry.name)) pages.push(path.join(dir, entry.name).split(path.sep).join("/"));
    }
  })("app");
  assert.deepEqual(pages.sort(), ["app/cargas/[compraId]/page.tsx", "app/cargas/page.tsx", "app/comprovantes/page.tsx", "app/dashboard/page.tsx", "app/financeiro/page.tsx", "app/indicadores/page.tsx", "app/login/page.tsx", "app/page.tsx", "app/registro-pagamentos/page.tsx", "app/relatorios/page.tsx", "app/select-mode/page.tsx", "app/visao-geral/page.tsx"]);
});

test("componentes de navegação e etapas não tocam serviços, API nem armazenamento de intenção", () => {
  for (const file of ["src/ui/layout/AppNavigation.tsx", "src/ui/layout/BottomNav.tsx", "src/ui/layout/AppHeader.tsx", "src/ui/forms/FormSteps.tsx", "src/ui/dashboard/QuickActionTile.tsx"]) {
    const text = read(file);
    assert.doesNotMatch(text, /@\/core\/http|axios|useMutation|useQuery|durable-creation|operational-version|sessionStorage/, file);
  }
});

test("etapas de formulário são apenas visuais: seções permanecem montadas e o envio é único", () => {
  const css = read("app/globals.css");
  assert.match(css, /\[data-form-step="1"\] \[data-step\]:not\(\[data-step~="1"\]\)/);
  assert.match(css, /@media \(max-width: 1279\.98px\)/);
  for (const file of ["src/modules/vendas/components/NovaVendaCard.tsx", "src/modules/compras/NovaCompraCard.tsx"]) {
    const text = read(file);
    assert.match(text, /<FormStepFooter/);
    // O 05-F encaminha a ação final ao rodapé sem criar outra mutação.
    assert.doesNotMatch(text.slice(text.indexOf("<FormStepFooter"), text.indexOf("/>", text.indexOf("<FormStepFooter"))), /createCompra|createVenda/);
  }
  const steps = read("src/ui/forms/FormSteps.tsx");
  assert.doesNotMatch(steps, /type="submit"/);
});

test("campos numéricos usam inputMode e não type=number (máscaras preservadas)", () => {
  for (const file of ["src/modules/vendas/components/NovaVendaCard.tsx", "src/modules/compras/NovaCompraCard.tsx", "src/modules/compras/components/CompraForm.tsx"]) {
    const text = read(file);
    assert.doesNotMatch(text, /type="number"/, file);
    assert.match(text, /inputMode/);
  }
  assert.match(read("src/modules/vendas/components/NovaVendaCard.tsx"), /inputMode="tel"/);
});

test("tokens: verde HMN como primária, contraste AA nos textos secundários e sem indigo residual", () => {
  const css = read("app/globals.css");
  assert.match(css, /--brand: #047857;/);
  assert.match(css, /--muted: #475569;/);
  assert.match(css, /--muted-soft: #71717a;/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  for (const file of ["app/globals.css", "src/modules/vendas/components/NovaVendaCard.tsx", "app/dashboard/page.tsx"]) {
    assert.doesNotMatch(read(file), /#6366f1|indigo-\d{2,3}/, file);
  }
});
