"use client";

import {
    useCallback,
    useEffect,
    useState,
} from "react";

import Link from "next/link";

import {
    ArrowRight,
    ArrowUp,
    Menu,
    ShieldCheck,
    X,
} from "lucide-react";

import {
    AnimatePresence,
    motion,
    useReducedMotion,
} from "motion/react";

type LandingNavigationProps = {
    signedIn: boolean;
};

const navigation = [
    {
        label: "Home",
        id: "home",
    },
    {
        label: "Features",
        id: "features",
    },
    {
        label: "Safety",
        id: "safety",
    },
    {
        label: "Monitoring",
        id: "monitoring",
    },
    {
        label: "About",
        id: "about",
    },
];

const NAVIGATION_OFFSET = 94;

export default function LandingNavigation({
    signedIn,
}: LandingNavigationProps) {
    const reduceMotion =
        useReducedMotion();

    const [
        mobileOpen,
        setMobileOpen,
    ] =
        useState(false);

    const [
        activeSection,
        setActiveSection,
    ] =
        useState("home");

    const [
        scrolled,
        setScrolled,
    ] =
        useState(false);

    const [
        scrollProgress,
        setScrollProgress,
    ] =
        useState(0);

    const [
        showBackToTop,
        setShowBackToTop,
    ] =
        useState(false);

    const scrollToElement =
        useCallback(
            (
                element: HTMLElement,
            ) => {
                const top =
                    element.getBoundingClientRect()
                        .top +
                    window.scrollY -
                    NAVIGATION_OFFSET;

                window.scrollTo({
                    top:
                        Math.max(
                            0,
                            top,
                        ),
                    behavior:
                        reduceMotion
                            ? "auto"
                            : "smooth",
                });
            },
            [reduceMotion],
        );

    /* ============================================================
       SCROLL STATE + ACTIVE SECTION + PROGRESS
    ============================================================ */

    useEffect(() => {
        let animationFrame = 0;

        const updateScrollState =
            () => {
                animationFrame = 0;

                const scrollY =
                    window.scrollY;

                setScrolled(
                    scrollY > 32,
                );

                setShowBackToTop(
                    scrollY > 700,
                );

                /* ---------------------------------------------
                   PAGE PROGRESS
                --------------------------------------------- */

                const documentHeight =
                    document.documentElement
                        .scrollHeight;

                const viewportHeight =
                    window.innerHeight;

                const maximumScroll =
                    documentHeight -
                    viewportHeight;

                const progress =
                    maximumScroll > 0
                        ? Math.min(
                            Math.max(
                                scrollY /
                                maximumScroll,
                                0,
                            ),
                            1,
                        )
                        : 0;

                setScrollProgress(
                    progress,
                );

                /* ---------------------------------------------
                   ACTIVE NAVIGATION SECTION
                --------------------------------------------- */

                let current =
                    "home";

                const activationPoint =
                    scrollY +
                    150;

                navigation.forEach(
                    (
                        item,
                    ) => {
                        const section =
                            document.getElementById(
                                item.id,
                            );

                        if (
                            !section
                        ) {
                            return;
                        }

                        if (
                            activationPoint >=
                            section.offsetTop
                        ) {
                            current =
                                item.id;
                        }
                    },
                );

                setActiveSection(
                    current,
                );
            };

        const handleScroll =
            () => {
                if (
                    animationFrame
                ) {
                    return;
                }

                animationFrame =
                    window.requestAnimationFrame(
                        updateScrollState,
                    );
            };

        updateScrollState();

        window.addEventListener(
            "scroll",
            handleScroll,
            {
                passive: true,
            },
        );

        window.addEventListener(
            "resize",
            handleScroll,
        );

        return () => {
            window.removeEventListener(
                "scroll",
                handleScroll,
            );

            window.removeEventListener(
                "resize",
                handleScroll,
            );

            if (
                animationFrame
            ) {
                window.cancelAnimationFrame(
                    animationFrame,
                );
            }
        };
    }, []);

    /* ============================================================
       SMOOTH ALL # ANCHOR LINKS

       This also fixes:
       - Meet the Developers
       - Footer links
       - Explore Platform
    ============================================================ */

    useEffect(() => {
        const handleAnchorClick =
            (
                event: MouseEvent,
            ) => {
                const clickedElement =
                    event.target as HTMLElement | null;

                if (
                    !clickedElement
                ) {
                    return;
                }

                const link =
                    clickedElement.closest(
                        'a[href^="#"]',
                    ) as HTMLAnchorElement | null;

                if (!link) {
                    return;
                }

                const href =
                    link.getAttribute(
                        "href",
                    );

                if (
                    !href ||
                    href === "#"
                ) {
                    return;
                }

                const id =
                    decodeURIComponent(
                        href.substring(
                            1,
                        ),
                    );

                const destination =
                    document.getElementById(
                        id,
                    );

                if (
                    !destination
                ) {
                    return;
                }

                event.preventDefault();

                setMobileOpen(
                    false,
                );

                scrollToElement(
                    destination,
                );

                window.history.replaceState(
                    null,
                    "",
                    `#${id}`,
                );
            };

        document.addEventListener(
            "click",
            handleAnchorClick,
        );

        return () => {
            document.removeEventListener(
                "click",
                handleAnchorClick,
            );
        };
    }, [
        scrollToElement,
    ]);

    /* ============================================================
       CORRECT HASH POSITION ON INITIAL LOAD
    ============================================================ */

    useEffect(() => {
        const hash =
            window.location.hash;

        if (
            !hash ||
            hash === "#"
        ) {
            return;
        }

        const id =
            decodeURIComponent(
                hash.substring(
                    1,
                ),
            );

        const timeout =
            window.setTimeout(
                () => {
                    const destination =
                        document.getElementById(
                            id,
                        );

                    if (
                        destination
                    ) {
                        scrollToElement(
                            destination,
                        );
                    }
                },
                80,
            );

        return () => {
            window.clearTimeout(
                timeout,
            );
        };
    }, [
        scrollToElement,
    ]);

    /* ============================================================
       CLOSE MOBILE NAV WITH ESCAPE
    ============================================================ */

    useEffect(() => {
        const handleKeyDown =
            (
                event: KeyboardEvent,
            ) => {
                if (
                    event.key ===
                    "Escape"
                ) {
                    setMobileOpen(
                        false,
                    );
                }
            };

        window.addEventListener(
            "keydown",
            handleKeyDown,
        );

        return () => {
            window.removeEventListener(
                "keydown",
                handleKeyDown,
            );
        };
    }, []);

    /* ============================================================
       NAVIGATION CLICK
    ============================================================ */

    function scrollToSection(
        id: string,
    ) {
        const destination =
            document.getElementById(
                id,
            );

        if (
            !destination
        ) {
            return;
        }

        setMobileOpen(
            false,
        );

        scrollToElement(
            destination,
        );

        window.history.replaceState(
            null,
            "",
            `#${id}`,
        );
    }

    /* ============================================================
       BACK TO TOP
    ============================================================ */

    function backToTop() {
        setMobileOpen(
            false,
        );

        window.scrollTo({
            top: 0,
            behavior:
                reduceMotion
                    ? "auto"
                    : "smooth",
        });

        window.history.replaceState(
            null,
            "",
            window.location.pathname,
        );
    }

    return (
        <>
            {/* =================================================
                PAGE SCROLL PROGRESS
            ================================================= */}

            <motion.div
                aria-hidden="true"
                className="pointer-events-none fixed inset-x-0 top-0 z-[120] h-[2px] origin-left bg-[#34D399] shadow-[0_0_10px_rgba(52,211,153,0.35)]"
                animate={{
                    scaleX:
                        scrollProgress,
                }}
                transition={{
                    duration: 0.08,
                    ease: "linear",
                }}
            />

            {/* =================================================
                FLOATING NAVIGATION
            ================================================= */}

            <motion.header
                initial={
                    reduceMotion
                        ? false
                        : {
                            opacity: 0,
                            y: -18,
                        }
                }
                animate={{
                    opacity: 1,
                    y: 0,
                }}
                transition={{
                    duration: 0.65,
                    ease: [
                        0.22,
                        1,
                        0.36,
                        1,
                    ],
                }}
                className="pointer-events-none fixed inset-x-0 top-0 z-[110] px-4 pt-4 sm:px-6 lg:px-8"
            >
                {/* =================================================
                    NAVBAR SHELL
                ================================================= */}

                <motion.div
                    initial={{
                        maxWidth: 1420,
                        y: 0,
                    }}
                    animate={{
                        maxWidth:
                            scrolled
                                ? 1180
                                : 1420,
                        y:
                            scrolled
                                ? 2
                                : 0,
                    }}
                    transition={{
                        duration: 0.35,
                        ease: [
                            0.22,
                            1,
                            0.36,
                            1,
                        ],
                    }}
                    className={[
                        "pointer-events-auto mx-auto grid h-[64px] grid-cols-[1fr_auto] items-center rounded-[20px] border px-4 transition-[background-color,border-color,box-shadow] duration-300 lg:grid-cols-[1fr_auto_1fr] lg:px-5",
                        scrolled
                            ? "border-white/[0.11] bg-[#06100C]/90 shadow-[0_16px_45px_rgba(0,0,0,0.22)] backdrop-blur-2xl"
                            : "border-white/[0.08] bg-[#06100C]/55 shadow-[0_10px_30px_rgba(0,0,0,0.10)] backdrop-blur-xl",
                    ].join(
                        " ",
                    )}
                >
                    {/* =================================================
                        BRAND
                    ================================================= */}

                    <button
                        type="button"
                        onClick={() =>
                            scrollToSection(
                                "home",
                            )
                        }
                        className="group flex items-center gap-3 justify-self-start"
                    >
                        <motion.div
                            whileHover={
                                reduceMotion
                                    ? undefined
                                    : {
                                        scale: 1.06,
                                        rotate: 2,
                                    }
                            }
                            transition={{
                                type: "spring",
                                stiffness: 280,
                                damping: 18,
                            }}
                            className="flex size-9 items-center justify-center rounded-[9px] border border-[#34D399]/18 bg-[#0B2118] text-[#4ADEA8]"
                        >
                            <ShieldCheck className="size-[17px]" />
                        </motion.div>

                        <div className="text-left">

                            <p className="text-[11px] font-bold tracking-[0.13em] text-white">
                                SMARTGUARD
                            </p>

                            <p className="mt-[2px] text-[6.5px] font-semibold uppercase tracking-[0.17em] text-white/35">
                                Intelligent Power
                            </p>

                        </div>
                    </button>

                    {/* =================================================
                        DESKTOP NAVIGATION
                    ================================================= */}

                    <nav className="hidden items-center justify-self-center rounded-full border border-white/[0.07] bg-white/[0.025] p-[4px] lg:flex">

                        {navigation.map(
                            (
                                item,
                            ) => {
                                const active =
                                    activeSection ===
                                    item.id;

                                return (
                                    <button
                                        key={
                                            item.id
                                        }
                                        type="button"
                                        onClick={() =>
                                            scrollToSection(
                                                item.id,
                                            )
                                        }
                                        className={[
                                            "relative flex h-[38px] min-w-[102px] items-center justify-center rounded-full px-4 text-[10px] font-semibold transition-all duration-200",
                                            active
                                                ? "bg-white/[0.085] text-white"
                                                : "text-white/52 hover:bg-white/[0.045] hover:text-white/85",
                                        ].join(
                                            " ",
                                        )}
                                    >
                                        {
                                            item.label
                                        }

                                        <motion.span
                                            animate={{
                                                width:
                                                    active
                                                        ? 18
                                                        : 0,
                                                opacity:
                                                    active
                                                        ? 1
                                                        : 0,
                                            }}
                                            transition={{
                                                duration: 0.22,
                                            }}
                                            className="absolute bottom-[5px] left-1/2 h-[2px] -translate-x-1/2 rounded-full bg-[#34D399]"
                                        />

                                    </button>
                                );
                            },
                        )}

                    </nav>

                    {/* =================================================
                        DESKTOP ACTIONS
                    ================================================= */}

                    <div className="hidden items-center justify-self-end gap-2 lg:flex">

                        {signedIn ? (
                            <Link
                                href="/dashboard"
                                className="group inline-flex h-[40px] items-center gap-2 rounded-full border border-[#34D399]/25 bg-[#0B281D] px-5 text-[9.5px] font-semibold text-[#C9F9E5] transition duration-200 hover:border-[#34D399]/50 hover:bg-[#103427]"
                            >
                                Dashboard

                                <ArrowRight className="size-[14px] transition-transform duration-200 group-hover:translate-x-1" />
                            </Link>
                        ) : (
                            <>
                                <Link
                                    href="/login"
                                    className="inline-flex h-[40px] items-center rounded-full px-4 text-[9.5px] font-semibold text-white/62 transition duration-200 hover:text-white"
                                >
                                    Login
                                </Link>

                                <Link
                                    href="/signup"
                                    className="group inline-flex h-[40px] items-center gap-2 rounded-full bg-[#10B981] px-5 text-[9.5px] font-bold text-[#04150D] transition duration-200 hover:bg-[#34D399]"
                                >
                                    Get Started

                                    <ArrowRight className="size-[14px] transition-transform duration-200 group-hover:translate-x-1" />
                                </Link>
                            </>
                        )}

                    </div>

                    {/* =================================================
                        MOBILE MENU BUTTON
                    ================================================= */}

                    <motion.button
                        type="button"
                        aria-label={
                            mobileOpen
                                ? "Close navigation"
                                : "Open navigation"
                        }
                        aria-expanded={
                            mobileOpen
                        }
                        onClick={() =>
                            setMobileOpen(
                                (
                                    current,
                                ) =>
                                    !current,
                            )
                        }
                        whileTap={
                            reduceMotion
                                ? undefined
                                : {
                                    scale: 0.92,
                                }
                        }
                        className="flex size-9 items-center justify-center justify-self-end rounded-[9px] border border-white/[0.08] bg-white/[0.035] text-white/75 lg:hidden"
                    >
                        {mobileOpen ? (
                            <X className="size-[15px]" />
                        ) : (
                            <Menu className="size-[15px]" />
                        )}
                    </motion.button>

                </motion.div>

                {/* =================================================
                    MOBILE PANEL
                ================================================= */}

                <AnimatePresence>

                    {mobileOpen ? (
                        <motion.div
                            initial={{
                                opacity: 0,
                                y: -8,
                                scale: 0.98,
                            }}
                            animate={{
                                opacity: 1,
                                y: 0,
                                scale: 1,
                            }}
                            exit={{
                                opacity: 0,
                                y: -8,
                                scale: 0.98,
                            }}
                            transition={{
                                duration: 0.2,
                            }}
                            className="pointer-events-auto mx-auto mt-2 max-w-[640px] overflow-hidden rounded-[18px] border border-white/[0.09] bg-[#06100C]/95 p-3 shadow-[0_20px_55px_rgba(0,0,0,0.3)] backdrop-blur-2xl lg:hidden"
                        >
                            <div className="space-y-1">

                                {navigation.map(
                                    (
                                        item,
                                    ) => {
                                        const active =
                                            activeSection ===
                                            item.id;

                                        return (
                                            <button
                                                key={
                                                    item.id
                                                }
                                                type="button"
                                                onClick={() =>
                                                    scrollToSection(
                                                        item.id,
                                                    )
                                                }
                                                className={[
                                                    "flex h-11 w-full items-center justify-between rounded-[10px] px-4 text-left text-[10px] font-semibold transition",
                                                    active
                                                        ? "bg-[#0C281D] text-[#7FE8BC]"
                                                        : "text-white/55 hover:bg-white/[0.04] hover:text-white",
                                                ].join(
                                                    " ",
                                                )}
                                            >
                                                {
                                                    item.label
                                                }

                                                {active ? (
                                                    <motion.span
                                                        layoutId="mobile-active-section"
                                                        className="size-1.5 rounded-full bg-[#34D399]"
                                                    />
                                                ) : null}

                                            </button>
                                        );
                                    },
                                )}

                            </div>

                            <div className="mt-3 border-t border-white/[0.07] pt-3">

                                {signedIn ? (
                                    <Link
                                        href="/dashboard"
                                        className="flex h-11 items-center justify-center rounded-[10px] bg-[#10B981] text-[10px] font-bold text-[#04150D]"
                                    >
                                        Open Dashboard
                                    </Link>
                                ) : (
                                    <div className="grid grid-cols-2 gap-2">

                                        <Link
                                            href="/login"
                                            className="flex h-11 items-center justify-center rounded-[10px] border border-white/[0.08] bg-white/[0.03] text-[10px] font-semibold text-white/65"
                                        >
                                            Login
                                        </Link>

                                        <Link
                                            href="/signup"
                                            className="flex h-11 items-center justify-center rounded-[10px] bg-[#10B981] text-[10px] font-bold text-[#04150D]"
                                        >
                                            Get Started
                                        </Link>

                                    </div>
                                )}

                            </div>

                        </motion.div>
                    ) : null}

                </AnimatePresence>

            </motion.header>

            {/* =================================================
                BACK TO TOP
            ================================================= */}

            <AnimatePresence>

                {showBackToTop ? (
                    <motion.button
                        type="button"
                        aria-label="Back to top"
                        onClick={
                            backToTop
                        }
                        initial={
                            reduceMotion
                                ? {
                                    opacity: 0,
                                }
                                : {
                                    opacity: 0,
                                    y: 12,
                                    scale: 0.9,
                                }
                        }
                        animate={{
                            opacity: 1,
                            y: 0,
                            scale: 1,
                        }}
                        exit={
                            reduceMotion
                                ? {
                                    opacity: 0,
                                }
                                : {
                                    opacity: 0,
                                    y: 12,
                                    scale: 0.9,
                                }
                        }
                        whileHover={
                            reduceMotion
                                ? undefined
                                : {
                                    y: -3,
                                }
                        }
                        whileTap={
                            reduceMotion
                                ? undefined
                                : {
                                    scale: 0.92,
                                }
                        }
                        className="fixed bottom-5 right-5 z-[100] flex size-11 items-center justify-center rounded-full border border-[#34D399]/20 bg-[#07140F]/92 text-[#4ADEA8] shadow-[0_14px_40px_rgba(0,0,0,0.24)] backdrop-blur-xl transition hover:border-[#34D399]/40 hover:bg-[#0A2118] sm:bottom-7 sm:right-7"
                    >
                        <ArrowUp className="size-[16px]" />
                    </motion.button>
                ) : null}

            </AnimatePresence>

        </>
    );
}