//! Keep the comments of authored nodes the extractor replaced with a copy.
//!
//! Codegen prints a comment with the node whose ID owns it. A copy made by
//! `clone_in` has no ID and a rebuilt node has a new one, so the comments in
//! front of the original, a bundler's `/* webpackChunkName */` among them, would
//! be left out. The copy still starts where the original did.
use oxc_ast::{AstKind, CommentPlacement, ast::Program};
use oxc_ast_visit::Visit;
use oxc_span::GetSpan;
use oxc_syntax::node::NodeId;
use rustc_hash::{FxHashMap, FxHashSet};

/// Give the ID of each comment's owner that left `program` to the node standing
/// in its place
pub(crate) fn follow_copies(program: &Program<'_>) {
    let mut owners = Owners::default();
    for comment in &program.comments {
        let Some(owner) = comment.node_id.get().filter(|id| *id != NodeId::ROOT) else {
            continue;
        };
        owners.present.insert(owner, false);
        if comment.placement == CommentPlacement::Leading {
            owners.starts.insert(comment.attached_to);
        }
    }
    if owners.starts.is_empty() {
        return;
    }
    owners.visit_program(program);
    for comment in &program.comments {
        if comment.placement == CommentPlacement::Leading
            && let Some(owner) = comment.node_id.get()
            && owners.present.get(&owner) == Some(&false)
            && let Some(copy) = owners.copies.get(&comment.attached_to)
        {
            copy.set_node_id(owner);
        }
    }
}

#[derive(Default)]
struct Owners<'a> {
    /// The offsets of the nodes comments lead
    starts: FxHashSet<u32>,
    /// Whether each node owning comments is still in the program
    present: FxHashMap<NodeId, bool>,
    /// The outermost other node starting at each offset
    copies: FxHashMap<u32, AstKind<'a>>,
}

impl<'a> Visit<'a> for Owners<'a> {
    fn enter_node(&mut self, kind: AstKind<'a>) {
        if let Some(present) = self.present.get_mut(&kind.node_id()) {
            *present = true;
            return;
        }
        let span = kind.span();
        if !span.is_empty()
            && !matches!(kind, AstKind::Program(_))
            && self.starts.contains(&span.start)
        {
            self.copies.entry(span.start).or_insert(kind);
        }
    }
}
