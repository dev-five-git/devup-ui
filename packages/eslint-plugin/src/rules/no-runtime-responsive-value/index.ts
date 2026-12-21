import {
  AST_NODE_TYPES,
  ESLintUtils,
  type TSESTree,
} from '@typescript-eslint/utils'
import type { Type, TypeChecker } from 'typescript'

import { ImportStorage, STYLE_COMPONENTS } from '../../utils/import-storage'
import { componentName, isPassThroughProp } from '../../utils/style-position'
import {
  findBinding,
  runtimeSource,
  spreadSides,
} from '../no-unknown-style-spread/runtime-source'

const createRule = ESLintUtils.RuleCreator<{ requiresTypeChecking: boolean }>(
  (name) =>
    `https://github.com/dev-five-git/devup-ui/tree/main/packages/eslint-plugin/src/rules/${name}`,
)

/** Whether a value of `type` can be an array */
function mayBeArray(checker: TypeChecker, type: Type): boolean {
  if (type.isUnion())
    return type.types.some((member) => mayBeArray(checker, member))
  if (type.isTypeParameter()) {
    const constraint = checker.getBaseConstraintOfType(type)
    return (
      !!constraint && constraint !== type && mayBeArray(checker, constraint)
    )
  }
  return checker.isArrayType(type) || checker.isTupleType(type)
}

export const noRuntimeResponsiveValue = createRule({
  name: 'no-runtime-responsive-value',
  defaultOptions: [],
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description:
        'Disallow style values read at runtime whose types allow a responsive array.',
      requiresTypeChecking: true,
    },
    messages: {
      runtimeResponsiveValue:
        'This value is read at runtime and its type allows an array. The build turns a responsive array into one class per breakpoint only where it can read the array; at runtime the array becomes a single invalid CSS value. Narrow the type to a single value, or write the array on the element.',
    },
  },
  create(context) {
    // A linter that parses without typescript-eslint (oxlint, or ESLint with
    // another parser) has no types for the rule to read: it reports nothing
    // there. With the parser, type information that is not set up still fails
    if (!context.sourceCode.parserServices?.esTreeNodeToTSNodeMap) return {}
    const services = ESLintUtils.getParserServices(context)
    const checker = services.program.getTypeChecker()
    const storage = new ImportStorage(context)
    const runtime = runtimeSource(context.sourceCode)
    const attributes: TSESTree.JSXAttribute[] = []
    return {
      ImportDeclaration(node) {
        storage.addImportByDeclaration(node)
      },
      JSXAttribute(node) {
        attributes.push(node)
      },
      'Program:exit'() {
        for (const node of attributes) {
          if (
            node.name.type !== AST_NODE_TYPES.JSXIdentifier ||
            isPassThroughProp(node.name.name) ||
            node.value?.type !== AST_NODE_TYPES.JSXExpressionContainer ||
            node.value.expression.type === AST_NODE_TYPES.JSXEmptyExpression
          )
            continue
          const name = componentName(node.parent.name, storage) ?? ''
          if (!STYLE_COMPONENTS.has(name)) continue
          // A parameter or a local of the component's name is another component
          const tag = node.parent.name
          const root =
            tag.type === AST_NODE_TYPES.JSXMemberExpression ? tag.object : tag
          if (
            root.type !== AST_NODE_TYPES.JSXIdentifier ||
            findBinding(context.sourceCode, root, root.name)?.defs[0]?.type !==
              'ImportBinding'
          )
            continue
          // Each value the expression can give is read on its own, as the
          // build reads the sides of a conditional
          const side = spreadSides(node.value.expression).find(
            (side) =>
              runtime(side) &&
              mayBeArray(checker, services.getTypeAtLocation(side)),
          )
          if (side)
            context.report({ node: side, messageId: 'runtimeResponsiveValue' })
        }
      },
    }
  },
})
