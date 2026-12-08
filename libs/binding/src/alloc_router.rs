//! Global allocator router that keeps big and over-aligned blocks away from the
//! main allocator.
//!
//! The native addon's main allocator is mimalloc 2.3.2 (vendored by the
//! `mimalloc` crate 0.1.52). Through mimalloc 2.5.3 a block bigger than
//! `MI_LARGE_OBJ_SIZE_MAX` (16 MiB on 64-bit), or aligned above
//! `MI_BLOCK_ALIGNMENT_MAX`, lives in a "huge" segment. Freed from a thread
//! other than the one that allocated it, the block is reset with
//! `MADV_FREE` (`MEM_RESET` on Windows), and the marks survive when the
//! segment is reused, so the OS can later zero pages of a live allocation
//! (microsoft/mimalloc#1510, fixed in 2.5.4: `src/free.c` calls
//! `_mi_segment_huge_page_reset`, `src/segment.c` resets with `_mi_os_reset`).
//! Batch extraction frees on the main thread the code and source maps that
//! workers produced, so it does free blocks across threads.
//!
//! Every block of at least [`LARGE_SIZE`] bytes or aligned above
//! [`SMALL_ALIGN_MAX`] goes to the large allocator, the system one, so the
//! small allocator never sees a request that could make a huge segment. In
//! 2.3.2 a page is huge when its block exceeds `MI_LARGE_OBJ_SIZE_MAX` or the
//! alignment exceeds `MI_BLOCK_ALIGNMENT_MAX` (`src/page.c`,
//! `mi_large_huge_page_alloc`), both half a segment: 16 MiB on 64-bit, 2 MiB
//! on 32-bit (`include/mimalloc/types.h`). Other over-aligned requests take
//! `size + align - 1` bytes (`src/alloc-aligned.c`), so the biggest request
//! here stays under 1 MiB + 4 KiB, far below either. Remove the router once a
//! published crate vendors mimalloc 2.5.4 or later.

use std::alloc::{GlobalAlloc, Layout};

/// Smallest block size that the large allocator serves.
pub const LARGE_SIZE: usize = 1 << 20;
/// Biggest alignment that the small allocator serves.
pub const SMALL_ALIGN_MAX: usize = 4096;

/// Routes each block by its layout: small ones to `S`, large ones to `L`.
pub struct AllocRouter<S, L> {
    small: S,
    large: L,
}

impl<S, L> AllocRouter<S, L> {
    pub const fn new(small: S, large: L) -> Self {
        Self { small, large }
    }
}

/// Whether a block of `size` bytes aligned to `align` belongs to the large allocator.
pub const fn is_large(size: usize, align: usize) -> bool {
    size >= LARGE_SIZE || align > SMALL_ALIGN_MAX
}

impl<S: GlobalAlloc, L: GlobalAlloc> AllocRouter<S, L> {
    /// Moves a block to the other allocator, freeing the old one on its own.
    ///
    /// # Safety
    /// The [`GlobalAlloc::realloc`] contract, with the two layouts on different sides.
    unsafe fn move_block(&self, ptr: *mut u8, old: Layout, new: Layout) -> *mut u8 {
        // SAFETY: `new` has the non-zero size and valid alignment realloc guarantees.
        let moved = unsafe { self.alloc(new) };
        if !moved.is_null() {
            // SAFETY: both blocks hold at least the copied bytes and are distinct;
            // the old block is freed by the side that made it.
            unsafe {
                std::ptr::copy_nonoverlapping(ptr, moved, old.size().min(new.size()));
                self.dealloc(ptr, old);
            }
        }
        moved
    }
}

// SAFETY: every block is freed or resized by the allocator that made it,
// since both choose it from the same layout. Each method branches directly
// rather than through a trait object, keeping the hot path free of indirection.
unsafe impl<S: GlobalAlloc, L: GlobalAlloc> GlobalAlloc for AllocRouter<S, L> {
    #[inline]
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        // SAFETY: forwarding the caller's contract.
        unsafe {
            if is_large(layout.size(), layout.align()) {
                self.large.alloc(layout)
            } else {
                self.small.alloc(layout)
            }
        }
    }

    #[inline]
    unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
        // SAFETY: forwarding the caller's contract.
        unsafe {
            if is_large(layout.size(), layout.align()) {
                self.large.alloc_zeroed(layout)
            } else {
                self.small.alloc_zeroed(layout)
            }
        }
    }

    #[inline]
    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        // SAFETY: `ptr` came from the side this same layout picks.
        unsafe {
            if is_large(layout.size(), layout.align()) {
                self.large.dealloc(ptr, layout);
            } else {
                self.small.dealloc(ptr, layout);
            }
        }
    }

    #[inline]
    unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, new_size: usize) -> *mut u8 {
        // SAFETY: realloc's contract makes `new_size` with the old alignment a valid layout.
        let new = unsafe { Layout::from_size_align_unchecked(new_size, layout.align()) };
        let large = is_large(layout.size(), layout.align());
        // SAFETY: on the same side, the side that made `ptr` resizes it.
        unsafe {
            if large != is_large(new_size, layout.align()) {
                self.move_block(ptr, layout, new)
            } else if large {
                self.large.realloc(ptr, layout, new_size)
            } else {
                self.small.realloc(ptr, layout, new_size)
            }
        }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use std::alloc::System;
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// The system allocator, counting the blocks it holds.
    #[derive(Default)]
    struct Counted(AtomicUsize);

    impl Counted {
        fn live(&self) -> usize {
            self.0.load(Ordering::SeqCst)
        }
    }

    unsafe impl GlobalAlloc for Counted {
        unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
            self.0.fetch_add(1, Ordering::SeqCst);
            unsafe { System.alloc(layout) }
        }

        unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
            self.0.fetch_add(1, Ordering::SeqCst);
            unsafe { System.alloc_zeroed(layout) }
        }

        unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
            self.0.fetch_sub(1, Ordering::SeqCst);
            unsafe { System.dealloc(ptr, layout) }
        }

        unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, new_size: usize) -> *mut u8 {
            unsafe { System.realloc(ptr, layout, new_size) }
        }
    }

    /// Refuses every allocation.
    struct Exhausted;

    unsafe impl GlobalAlloc for Exhausted {
        unsafe fn alloc(&self, _: Layout) -> *mut u8 {
            std::ptr::null_mut()
        }

        unsafe fn dealloc(&self, _: *mut u8, _: Layout) {}
    }

    type Router = AllocRouter<Counted, Counted>;

    fn router() -> Router {
        AllocRouter::new(Counted::default(), Counted::default())
    }

    fn layout(size: usize, align: usize) -> Layout {
        Layout::from_size_align(size, align).unwrap()
    }

    fn live(router: &Router) -> (usize, usize) {
        (router.small.live(), router.large.live())
    }

    fn fill(ptr: *mut u8, size: usize) {
        for i in 0..size {
            unsafe { ptr.add(i).write(i as u8) };
        }
    }

    fn holds_fill(ptr: *const u8, size: usize) -> bool {
        (0..size).all(|i| unsafe { ptr.add(i).read() } == i as u8)
    }

    #[test]
    fn bounds_keep_mimalloc_far_from_huge_segments() {
        // MI_LARGE_OBJ_SIZE_MAX and MI_BLOCK_ALIGNMENT_MAX are half a segment:
        // 16 MiB on 64-bit, 2 MiB on 32-bit. Over-alignment adds `align - 1`.
        let smallest_huge = if cfg!(target_pointer_width = "64") {
            16 << 20
        } else {
            2 << 20
        };
        assert!(LARGE_SIZE - 1 + SMALL_ALIGN_MAX - 1 < smallest_huge);
        assert!(SMALL_ALIGN_MAX < smallest_huge);
    }

    #[test]
    fn routes_by_size_and_alignment() {
        assert!(!is_large(0, 1));
        assert!(!is_large(LARGE_SIZE - 1, SMALL_ALIGN_MAX));
        assert!(is_large(LARGE_SIZE, 1));
        assert!(is_large(1, SMALL_ALIGN_MAX * 2));
        let router = router();
        for (size, align, side) in [
            (16, 8, (1, 0)),
            (LARGE_SIZE - 1, 16, (1, 0)),
            (64, SMALL_ALIGN_MAX, (1, 0)),
            (LARGE_SIZE, 8, (0, 1)),
            (32 << 20, 8, (0, 1)),
            (64, SMALL_ALIGN_MAX * 2, (0, 1)),
        ] {
            let layout = layout(size, align);
            let ptr = unsafe { router.alloc(layout) };
            assert!(!ptr.is_null());
            assert_eq!(ptr as usize % align, 0);
            assert_eq!(live(&router), side);
            unsafe { router.dealloc(ptr, layout) };
            assert_eq!(live(&router), (0, 0));
        }
    }

    #[test]
    fn zeroed_blocks_are_zero_on_both_sides() {
        let router = router();
        for (size, side) in [(4096, (1, 0)), (LARGE_SIZE * 2, (0, 1))] {
            let layout = layout(size, 8);
            let ptr = unsafe { router.alloc_zeroed(layout) };
            assert_eq!(live(&router), side);
            assert!((0..size).all(|i| unsafe { ptr.add(i).read() } == 0));
            unsafe { router.dealloc(ptr, layout) };
        }
        assert_eq!(live(&router), (0, 0));
    }

    #[test]
    fn realloc_moves_across_the_boundary_and_keeps_the_data() {
        let router = router();
        let small = layout(1000, 8);
        let ptr = unsafe { router.alloc(small) };
        fill(ptr, 1000);
        // Within the small side
        let ptr = unsafe { router.realloc(ptr, small, 4000) };
        assert!(holds_fill(ptr, 1000));
        assert_eq!(live(&router), (1, 0));
        // Small to large
        let ptr = unsafe { router.realloc(ptr, layout(4000, 8), LARGE_SIZE + 10) };
        assert_eq!(live(&router), (0, 1));
        assert!(holds_fill(ptr, 1000));
        fill(ptr, LARGE_SIZE + 10);
        // Within the large side
        let ptr = unsafe { router.realloc(ptr, layout(LARGE_SIZE + 10, 8), LARGE_SIZE * 3) };
        assert_eq!(live(&router), (0, 1));
        assert!(holds_fill(ptr, LARGE_SIZE + 10));
        // Large to small
        let ptr = unsafe { router.realloc(ptr, layout(LARGE_SIZE * 3, 8), 500) };
        assert_eq!(live(&router), (1, 0));
        assert!(holds_fill(ptr, 500));
        unsafe { router.dealloc(ptr, layout(500, 8)) };
        assert_eq!(live(&router), (0, 0));
    }

    #[test]
    fn over_aligned_realloc_stays_large_and_aligned() {
        let router = router();
        let align = SMALL_ALIGN_MAX * 4;
        let ptr = unsafe { router.alloc(layout(100, align)) };
        fill(ptr, 100);
        let ptr = unsafe { router.realloc(ptr, layout(100, align), 50) };
        assert_eq!(ptr as usize % align, 0);
        assert_eq!(live(&router), (0, 1));
        assert!(holds_fill(ptr, 50));
        unsafe { router.dealloc(ptr, layout(50, align)) };
        assert_eq!(live(&router), (0, 0));
    }

    #[test]
    fn failed_move_keeps_the_old_block() {
        let router = AllocRouter::new(Counted::default(), Exhausted);
        let small = layout(64, 8);
        let ptr = unsafe { router.alloc(small) };
        assert!(unsafe { router.realloc(ptr, small, LARGE_SIZE) }.is_null());
        assert_eq!(router.small.live(), 1);
        unsafe { router.dealloc(ptr, small) };
        assert_eq!(router.small.live(), 0);
    }

    #[test]
    fn large_blocks_freed_on_another_thread_use_the_large_side() {
        static ROUTER: AllocRouter<mimalloc::MiMalloc, Counted> =
            AllocRouter::new(mimalloc::MiMalloc, Counted(AtomicUsize::new(0)));
        let sizes = [64, LARGE_SIZE, 20 << 20];
        let blocks = std::thread::scope(|scope| {
            scope
                .spawn(|| {
                    sizes.map(|size| {
                        let ptr = unsafe { ROUTER.alloc(layout(size, 8)) };
                        fill(ptr, size);
                        ptr as usize
                    })
                })
                .join()
                .unwrap()
        });
        assert_eq!(ROUTER.large.live(), 2);
        for (ptr, size) in blocks.into_iter().zip(sizes) {
            assert!(holds_fill(ptr as *const u8, size));
            unsafe { ROUTER.dealloc(ptr as *mut u8, layout(size, 8)) };
        }
        assert_eq!(ROUTER.large.live(), 0);
    }
}
