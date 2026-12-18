export function operationalMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof error.response === "object" &&
    error.response !== null
  ) {
    const r = error.response;
    if ("status" in r) {
      if (r.status === 401)
        return "Sua sessão expirou. Entre novamente com o mesmo operador para conferir o registro.";
      if (r.status === 404)
        return "Registro não encontrado. Reconsulte os dados; não repita uma operação de resultado incerto.";
      if (r.status === 410)
        return "Esta intenção está preservada no histórico. Confira a operação anterior antes de prosseguir.";
      if (r.status === 428)
        return "É necessário conferir a versão ou os dados da operação. O rascunho foi preservado.";
      if (typeof r.status === "number" && r.status >= 500)
        return "Não foi possível confirmar o resultado. Use Consultar resultado antes de registrar novamente.";
    }
    if (
      "data" in r &&
      typeof r.data === "object" &&
      r.data !== null &&
      "message" in r.data
    ) {
      if (typeof r.data.message === "string") return r.data.message;
      if (Array.isArray(r.data.message))
        return r.data.message
          .filter((item: unknown) => typeof item === "string")
          .join(". ");
    }
  }
  if (
    error instanceof Error &&
    /network error|timeout|fetch failed/i.test(error.message)
  )
    return "A resposta não foi confirmada. Preserve os dados e use a conferência do resultado antes de registrar novamente.";
  return error instanceof Error
    ? error.message
    : "Não foi possível confirmar a operação. Preserve os dados e confira o resultado.";
}
export function isVersionConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof error.response === "object" &&
    error.response !== null &&
    "data" in error.response &&
    typeof error.response.data === "object" &&
    error.response.data !== null &&
    "code" in error.response.data &&
    error.response.data.code === "OPERACAO_DESATUALIZADA"
  );
}

/**
 * Resultado incerto: a requisição pode ter sido persistida, mas a resposta não chegou
 * (queda de rede, timeout, erro 5xx). Nunca é um erro de validação do servidor.
 */
export function isResultUncertain(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("response" in error && typeof error.response === "object" && error.response !== null) {
    return "status" in error.response && typeof error.response.status === "number" && error.response.status >= 500;
  }
  return error instanceof Error && /network error|timeout|fetch failed|aborted/i.test(error.message);
}
