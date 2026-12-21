use crate::constant::{M_BASE_ARRAY, N_BASE_ARRAY};

#[inline]
pub fn num_to_nm_base(num: usize) -> String {
    let mut result = String::new();
    push_nm_base(&mut result, num);
    result
}

/// Numbers whose plain name ends in "ad" come every this many, after the first
const AD_PERIOD: usize = M_BASE_ARRAY.len() * M_BASE_ARRAY.len();

/// The first number whose plain name ends in "ad": "ad" itself
const FIRST_AD: usize = N_BASE_ARRAY.len() + 3;

/// The second one, "aad"; the others follow every [`AD_PERIOD`]
const SECOND_AD: usize = FIRST_AD + M_BASE_ARRAY.len() * N_BASE_ARRAY.len();

/// How many numbers up to `plain` have a plain name ending in "ad"
const fn ad_names_up_to(plain: usize) -> usize {
    if plain < FIRST_AD {
        0
    } else if plain < SECOND_AD {
        1
    } else {
        2 + (plain - SECOND_AD) / AD_PERIOD
    }
}

/// The number whose plain name names `num`: `num`, past every number whose
/// plain name ends in "ad". Ad blockers hide a class ending in "ad", so no
/// number is named by one; and none is spelled with a dash instead, which
/// separates a file's name from a class's ("a-d" is class "d" of file "a").
const fn skip_ad_names(num: usize) -> usize {
    let mut skipped = 0;
    loop {
        let passed = ad_names_up_to(num + skipped);
        if passed == skipped {
            return num + skipped;
        }
        skipped = passed;
    }
}

/// Append the name of `num` to `result`, as [`num_to_nm_base`] writes it
pub fn push_nm_base(result: &mut String, num: usize) {
    let num = skip_ad_names(num);
    if num == 0 {
        result.push(char::from(N_BASE_ARRAY[0]));
        return;
    }

    let first_base = N_BASE_ARRAY.len();
    let other_base = M_BASE_ARRAY.len();

    // Emit ASCII digits least-significant first into a stack buffer,
    // then build the string in reverse; usize::MAX needs at most 13 digits here.
    let mut buf = [0u8; 16];
    let mut len = 0;
    let mut n = num;

    while n > 0 {
        if n < first_base {
            buf[len] = N_BASE_ARRAY[n];
            len += 1;
            break;
        }
        buf[len] = M_BASE_ARRAY[(n - first_base) % other_base];
        len += 1;
        n = (n - first_base) / other_base;
        if n == 0 {
            buf[len] = N_BASE_ARRAY[0];
            len += 1;
            break;
        }
    }
    result.reserve(len);
    // The bytes are all ASCII, least significant first
    for &b in buf[..len].iter().rev() {
        result.push(char::from(b));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[rstest]
    #[case(0, "a")]
    #[case(1, "b")]
    #[case(2, "c")]
    #[case(3, "d")]
    #[case(4, "e")]
    #[case(5, "f")]
    #[case(6, "g")]
    #[case(7, "h")]
    #[case(8, "i")]
    #[case(9, "j")]
    #[case(10, "k")]
    #[case(11, "l")]
    #[case(12, "m")]
    #[case(13, "n")]
    #[case(14, "o")]
    #[case(15, "p")]
    #[case(16, "q")]
    #[case(17, "r")]
    #[case(18, "s")]
    #[case(19, "t")]
    #[case(20, "u")]
    #[case(21, "v")]
    #[case(22, "w")]
    #[case(23, "x")]
    #[case(24, "y")]
    #[case(25, "z")]
    #[case(26, "_")]
    #[case(27, "aa")]
    #[case(28, "ab")]
    #[case(29, "ac")]
    #[case(30, "ae")]
    #[case(31, "af")]
    #[case(32, "ag")]
    #[case(33, "ah")]
    #[case(34, "ai")]
    #[case(35, "aj")]
    #[case(36, "ak")]
    #[case(37, "al")]
    #[case(38, "am")]
    #[case(39, "an")]
    #[case(40, "ao")]
    #[case(41, "ap")]
    #[case(42, "aq")]
    #[case(43, "ar")]
    #[case(44, "as")]
    #[case(45, "at")]
    #[case(46, "au")]
    #[case(47, "av")]
    #[case(48, "aw")]
    #[case(49, "ax")]
    #[case(50, "ay")]
    #[case(51, "az")]
    #[case(52, "a0")]
    #[case(53, "a1")]
    #[case(54, "a2")]
    #[case(55, "a3")]
    #[case(56, "a4")]
    #[case(57, "a5")]
    #[case(58, "a6")]
    #[case(59, "a7")]
    #[case(60, "a8")]
    #[case(61, "a9")]
    #[case(62, "a_")]
    #[case(63, "ba")]
    #[case(64, "bb")]
    #[case(65, "bc")]
    #[case(66, "bd")]
    #[case(67, "be")]
    #[case(68, "bf")]
    #[case(69, "bg")]
    #[case(70, "bh")]
    #[case(71, "bi")]
    #[case(72, "bj")]
    #[case(73, "bk")]
    #[case(74, "bl")]
    #[case(75, "bm")]
    #[case(76, "bn")]
    #[case(77, "bo")]
    #[case(78, "bp")]
    #[case(79, "bq")]
    #[case(80, "br")]
    #[case(81, "bs")]
    #[case(82, "bt")]
    #[case(83, "bu")]
    #[case(84, "bv")]
    #[case(85, "bw")]
    #[case(86, "bx")]
    #[case(87, "by")]
    #[case(88, "bz")]
    #[case(89, "b0")]
    #[case(90, "b1")]
    #[case(91, "b2")]
    #[case(987, "z_")]
    #[case(998, "_k")]
    #[case(999, "_l")]
    #[case(1026, "aab")]
    #[case(1027, "aac")]
    #[case(2394, "bab")]
    #[case(2395, "bac")]
    fn test_num_to_nm_base_rstest(#[case] input: usize, #[case] expected: &str) {
        assert_eq!(num_to_nm_base(input), expected);
    }

    #[rstest]
    #[case(0)]
    #[case(30)]
    #[case(1026)]
    fn push_nm_base_appends_the_name(#[case] input: usize) {
        let mut written = String::from("x-");
        push_nm_base(&mut written, input);
        assert_eq!(written, format!("x-{}", num_to_nm_base(input)));
    }

    /// A dash separates a file's name from a class's, so a name holding one
    /// would be another class's name: "a-d" is class "d" of file "a"
    #[test]
    fn no_name_ends_in_ad_or_holds_a_dash() {
        let mut names = std::collections::HashSet::new();
        for num in 0..200_000 {
            let name = num_to_nm_base(num);
            assert!(!name.ends_with("ad"), "{num} is named {name}");
            assert!(!name.contains('-'), "{num} is named {name}");
            assert!(names.insert(name), "{num} shares a name");
        }
    }

    #[rstest]
    #[case(29, 29)]
    #[case(30, 31)]
    #[case(1027, 1028)]
    #[case(1028, 1030)]
    #[case(2395, 2397)]
    #[case(2396, 2399)]
    fn skip_ad_names_passes_every_ad_name(#[case] num: usize, #[case] plain: usize) {
        assert_eq!(skip_ad_names(num), plain);
    }

    /// Global class 30 was spelled "a-d", the name of class 3 of file 0
    #[test]
    fn a_global_class_is_no_class_of_a_file() {
        let global: std::collections::HashSet<String> = (0..5_000)
            .map(|class| crate::numbered_name("", None, class))
            .collect();
        for file in 0..100 {
            for class in 0..100 {
                let scoped = crate::numbered_name("", Some(file), class);
                assert!(!global.contains(&scoped), "{scoped} names a global class");
            }
        }
        assert_ne!(
            crate::numbered_name("", None, 30),
            crate::numbered_name("", Some(0), 3)
        );
    }
}
