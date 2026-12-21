import type {
  Declaration,
  ExportAssignment,
  Type,
  TypeChecker,
} from 'typescript'

/** The declarations of the props React's own elements take */
export interface DomDeclarations {
  /** Those React's types declare themselves */
  readonly own: ReadonlySet<Declaration>
  /**
   * Those any file declares: React's, and what another package's types or a
   * generated file adds to React's interfaces (`tw`, the `css` prop)
   */
  readonly every: ReadonlySet<Declaration>
}

export function domProperties(
  checker: TypeChecker,
  element: Type,
): DomDeclarations | undefined {
  const declarations = element.getSymbol()?.getDeclarations() ?? []
  const parent = declarations
    .map((node) => node.parent?.parent)
    .find((candidate) =>
      candidate
        ?.getSourceFile()
        .statements.filter(
          (statement): statement is ExportAssignment =>
            'isExportEquals' in statement && statement.isExportEquals === true,
        )
        .some((statement) =>
          checker
            .getSymbolAtLocation(statement.expression)
            ?.getDeclarations()
            ?.some((declaration) => declaration === candidate),
        ),
    )
  if (!parent) return undefined
  const originalFile = parent.getSourceFile()
  const namespace = parent
    .getChildren()
    .map((node) => checker.getSymbolAtLocation(node))
    .find((symbol) =>
      symbol?.getDeclarations()?.some((declaration) => declaration === parent),
    )
  const jsx =
    namespace &&
    checker
      .getExportsOfModule(namespace)
      .find((symbol) => symbol.name === 'JSX')
  const intrinsic =
    jsx &&
    checker
      .getExportsOfModule(jsx)
      .find((symbol) => symbol.name === 'IntrinsicElements')
  if (!intrinsic) return undefined
  const own = new Set<Declaration>()
  const every = new Set<Declaration>()
  for (const tag of checker.getPropertiesOfType(
    checker.getDeclaredTypeOfSymbol(intrinsic),
  )) {
    const origins = tag.getDeclarations() ?? []
    if (
      !origins.length ||
      !origins.some((node) => node.getSourceFile() === originalFile)
    )
      continue
    const props = checker.getTypeOfSymbolAtLocation(tag, parent)
    for (const property of checker.getPropertiesOfType(props)) {
      for (const declaration of property.getDeclarations() ?? []) {
        every.add(declaration)
        if (declaration.getSourceFile() === originalFile) own.add(declaration)
      }
    }
  }
  return { own, every }
}
