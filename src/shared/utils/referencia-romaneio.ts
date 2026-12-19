/** Venda vinculada a uma carga mostra a folha da compra como "Romaneio"; o número interno continua identificando a venda. */
export interface DadosReferenciaVenda {
  numeroRomaneio?: string | null;
  compraOrigemNumeroFolha?: string | null;
}

export function romaneioVisivel(venda: DadosReferenciaVenda): string | null {
  return venda.compraOrigemNumeroFolha?.trim() || venda.numeroRomaneio?.trim() || null;
}

/** Número interno da venda, quando difere da referência da carga. */
export function documentoInternoDaVenda(venda: DadosReferenciaVenda): string | null {
  const carga = venda.compraOrigemNumeroFolha?.trim();
  const interno = venda.numeroRomaneio?.trim();
  return carga && interno && carga !== interno ? interno : null;
}
