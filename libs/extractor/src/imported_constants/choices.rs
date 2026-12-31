//! A `const` written as a condition, such as
//! `const line = on ? '0 0 $primary' : '0 0 $control'`. Only running the code
//! tells what it holds, but the build knows what it may hold, so a style
//! reading it chooses by comparing it with each value:
//! `line === '0 0 $primary' ? '0 0 $primary' : '0 0 $control'`. The condition
//! itself is not repeated there, where another binding may hide what it reads
//! or that may have changed since.

use oxc_allocator::{CloneIn, GetAllocator};
use oxc_ast::ast::{
    ArrayExpressionElement, Expression, JSXAttributeItem, JSXAttributeValue, ObjectPropertyKind,
};
use oxc_span::{GetSpan, SPAN};
use oxc_syntax::operator::{BinaryOperator, LogicalOperator};
use oxc_syntax::symbol::SymbolId;
use rustc_hash::FxHashMap;

use super::{Constant, ConstantReads, Inline, component_style_object_property, constant_literal};
use crate::utils::{unwrap_syntax_only, unwrap_syntax_only_mut};

/// What a `const` written as a condition may hold
#[derive(Default)]
pub(super) struct Choice {
    values: Vec<Constant>,
    /// Whether it may hold what stops a `&&` as well, which gives no style
    empty: bool,
    /// Whether it may hold something the build does not know as well
    open: bool,
}

impl Choice {
    /// What `init` may give. Among values the build does not know, only
    /// theme tokens are told apart: a CSS variable set at runtime carries any
    /// other value, but holds a token as its bare text.
    pub(super) fn read(
        init: &Expression<'_>,
        declarations: &FxHashMap<SymbolId, Expression<'_>>,
        reads: &ConstantReads<'_>,
    ) -> Option<Self> {
        let mut choice = Self::default();
        choice.collect(init, declarations, reads);
        if choice.open {
            choice
                .values
                .retain(|value| matches!(value, Constant::String(text) if text.contains('$')));
        }
        (!choice.values.is_empty()).then_some(choice)
    }

    fn collect(
        &mut self,
        value: &Expression<'_>,
        declarations: &FxHashMap<SymbolId, Expression<'_>>,
        reads: &ConstantReads<'_>,
    ) {
        match unwrap_syntax_only(value) {
            Expression::ConditionalExpression(branch) => {
                let holds = reads.holds(&branch.test);
                if holds != Some(false) {
                    self.collect(&branch.consequent, declarations, reads);
                }
                if holds != Some(true) {
                    self.collect(&branch.alternate, declarations, reads);
                }
            }
            Expression::LogicalExpression(branch) if branch.operator == LogicalOperator::And => {
                let holds = reads.holds(&branch.left);
                if holds == Some(false) {
                    self.collect(&branch.left, declarations, reads);
                } else {
                    self.empty |= holds.is_none();
                    self.collect(&branch.right, declarations, reads);
                }
            }
            Expression::LogicalExpression(branch) => {
                let empty = self.empty;
                self.collect(&branch.left, declarations, reads);
                if branch.operator == LogicalOperator::Or {
                    self.empty = empty;
                }
                self.collect(&branch.right, declarations, reads);
            }
            value => {
                if let Some(constant) = reads.operand(value).filter(is_told_apart) {
                    let literal = constant.js_literal();
                    if self
                        .values
                        .iter()
                        .all(|known| known.js_literal() != literal)
                    {
                        self.values.push(constant);
                    }
                } else if let Expression::Identifier(identifier) = value
                    && let Some(symbol) = reads.initialized(identifier)
                    && let Some(init) = declarations.get(&symbol)
                {
                    self.collect(init, declarations, reads);
                } else {
                    self.open = true;
                }
            }
        }
    }
}

/// Whether `===` tells `constant` from every other value: `NaN` equals nothing,
/// `-0` equals `0`, and an object is another one each time it is written
const fn is_told_apart(constant: &Constant) -> bool {
    match constant {
        Constant::Number(number) => number.is_finite() && number.to_bits() != (-0.0_f64).to_bits(),
        constant => matches!(
            constant,
            Constant::String(_) | Constant::Null | Constant::Bool(_) | Constant::Undefined
        ),
    }
}

impl<'a> Inline<'_, 'a> {
    /// Choose in `attribute` of a style component, as [`Self::choose`] does
    pub(super) fn choose_attribute(&self, attribute: &mut JSXAttributeItem<'a>) {
        match attribute {
            JSXAttributeItem::Attribute(attribute) => {
                if let Some(JSXAttributeValue::ExpressionContainer(container)) =
                    &mut attribute.value
                    && let Some(value) = container.expression.as_expression_mut()
                {
                    self.choose(value, false);
                }
            }
            JSXAttributeItem::SpreadAttribute(spread) => self.choose(&mut spread.argument, true),
        }
    }

    /// Write out the choice wherever the whole value of a style in `value`
    /// reads one, `props` telling an object of props from such a value. A
    /// template, a call or a comparison reading one stays as written: with the
    /// condition in its place it would be no more static
    pub(super) fn choose(&self, value: &mut Expression<'a>, props: bool) {
        if self.choices.is_empty() {
            return;
        }
        let value = unwrap_syntax_only_mut(value);
        match value {
            Expression::ConditionalExpression(branch) => {
                self.choose(&mut branch.consequent, props);
                self.choose(&mut branch.alternate, props);
            }
            Expression::LogicalExpression(branch) => {
                if branch.operator == LogicalOperator::Coalesce {
                    self.choose(&mut branch.left, props);
                }
                self.choose(&mut branch.right, props);
            }
            Expression::ArrayExpression(array) => {
                for element in array
                    .elements
                    .iter_mut()
                    .filter_map(ArrayExpressionElement::as_expression_mut)
                {
                    self.choose(element, props);
                }
            }
            Expression::ObjectExpression(object) => {
                for property in &mut object.properties {
                    if props && !component_style_object_property(property) {
                        continue;
                    }
                    if let ObjectPropertyKind::ObjectProperty(property) = property {
                        self.choose(&mut property.value, false);
                    } else if let ObjectPropertyKind::SpreadProperty(spread) = property {
                        self.choose(&mut spread.argument, true);
                    }
                }
            }
            Expression::Identifier(identifier) if !props => {
                if let Some(symbol) = self.values().initialized(identifier)
                    && let Some(choice) = self.choices.get(&symbol)
                {
                    *value = self.chosen_by_value(choice, value);
                }
            }
            _ => {}
        }
    }

    /// `choice` as conditions comparing `read`, in the order the values are written
    fn chosen_by_value(&self, choice: &Choice, read: &Expression<'a>) -> Expression<'a> {
        let builder = self.ast_builder;
        let copy = || read.clone_in_with_semantic_ids(builder.allocator());
        let undefined = || Expression::new_identifier(SPAN, "undefined", builder);
        let literal =
            |value: &Constant| constant_literal(builder, value, false).unwrap_or_else(undefined);
        let mut values = choice.values.iter().rev();
        let rest = if choice.open {
            copy()
        } else if choice.empty {
            undefined()
        } else {
            values.next().map_or_else(undefined, literal)
        };
        values.fold(rest, |rest, value| {
            Expression::new_conditional_expression(
                read.span(),
                Expression::new_binary_expression(
                    SPAN,
                    copy(),
                    BinaryOperator::StrictEquality,
                    literal(value),
                    builder,
                ),
                literal(value),
                rest,
                builder,
            )
        })
    }
}
