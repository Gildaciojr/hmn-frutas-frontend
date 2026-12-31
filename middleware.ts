import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const token = request.cookies.get("token")?.value;

  const { pathname } = request.nextUrl;

  ////////////////////////////////////////////////////////////
  // ROTAS PÚBLICAS
  ////////////////////////////////////////////////////////////

  const publicRoutes = [
    "/",
    "/login",
    "/select-mode",
  ];

  const isPublic = publicRoutes.some((route) =>
    pathname === route,
  );

  ////////////////////////////////////////////////////////////
  // PROTEGE SOMENTE ÁREAS INTERNAS
  ////////////////////////////////////////////////////////////

  if (
    !token &&
    !isPublic &&
    (
      pathname.startsWith("/dashboard") ||
      pathname.startsWith("/financeiro") ||
      pathname.startsWith("/relatorios") ||
      pathname.startsWith("/visao-geral") ||
      pathname.startsWith("/indicadores") ||
      pathname.startsWith("/registro-pagamentos") ||
      pathname.startsWith("/comprovantes") ||
      pathname === "/cargas" ||
      pathname.startsWith("/cargas/")
    )
  ) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  ////////////////////////////////////////////////////////////
  // LOGIN ANTIGO
  ////////////////////////////////////////////////////////////

  if (token && pathname === "/login") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/select-mode",
    "/dashboard/:path*",
    "/financeiro/:path*",
    "/relatorios/:path*",
    "/visao-geral/:path*",
    "/indicadores/:path*",
    "/registro-pagamentos/:path*",
    "/comprovantes/:path*",
    "/cargas/:path*",
  ],
};
