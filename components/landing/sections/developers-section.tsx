"use client";

import Image from "next/image";

import type { ReactNode } from "react";

import {
    CircuitBoard,
    Code2,
    FileText,
    FlaskConical,
    ShieldCheck,
    Wrench,
} from "lucide-react";

import {
    motion,
    useReducedMotion,
} from "motion/react";

type Developer = {
    number: string;
    name: string;
    nickname: string;
    school: string;
    role: string;
    specialties: string[];
    contribution: string;
    initials: string;
    image: string;
    icon: ReactNode;
};

const developers: Developer[] = [
    {
        number: "01",
        name: "Aldhrey D. De Luna",
        nickname: "Xzyber",
        school: "Pampanga State University",
        role: "Project Lead / Web Developer",
        specialties: [
            "Web Development",
            "Database Setup",
            "Supabase Setup",
            "Resend Setup",
            "Project Oversight",
        ],
        contribution:
            "Led the overall development of SmartGuard and supervised the project's technical implementation. Responsible for the complete SmartGuard website, database setup, Supabase configuration, authentication infrastructure, Resend email integration, and overall coordination of project development.",
        initials: "AD",
        image: "/developers/aldhrey-de-luna.png",
        icon: <Code2 className="size-[18px]" />,
    },
    {
        number: "02",
        name: "Hannah Alexa Abesamis",
        nickname: "Queen",
        school: "School / University Name",
        role: "Hardware Lead",
        specialties: [
            "Materials Research",
            "Hardware Compatibility",
            "Component Research",
            "Chassis Creation",
        ],
        contribution:
            "Led the SmartGuard hardware development process, including materials research, component evaluation, hardware compatibility checking, hardware planning, and development of the physical chassis and enclosure.",
        initials: "HA",
        image: "/developers/hannah-abesamis.png",
        icon: <CircuitBoard className="size-[18px]" />,
    },
    {
        number: "03",
        name: "Ivan Kurt Yalung",
        nickname: "Yaonev",
        school: "School / University Name",
        role: "Electronics Design & Fabrication",
        specialties: [
            "Schematic Design",
            "3D Design",
            "PCB Etching",
            "Hardware Fabrication",
        ],
        contribution:
            "Responsible for SmartGuard's schematic development, 3D design work, PCB preparation and etching, and the fabrication of the physical electronic hardware used in the project.",
        initials: "IY",
        image: "/developers/ivan-yalung.png",
        icon: <Wrench className="size-[18px]" />,
    },
    {
        number: "04",
        name: "Louise Anne Espiritu",
        nickname: "Louise",
        school: "School / University Name",
        role: "Engineering Calculations / Documentation Lead",
        specialties: [
            "Electrical Calculations",
            "Current Calculations",
            "Research Paper",
            "Technical Documentation",
        ],
        contribution:
            "Responsible for mathematical and electrical calculations used throughout the SmartGuard project, including current and related engineering computations. Led the research paper and coordinated the project's technical documentation.",
        initials: "LE",
        image: "/developers/louise-espiritu.png",
        icon: <FileText className="size-[18px]" />,
    },
    {
        number: "05",
        name: "Reymark P. Laxa",
        nickname: "Ivanna",
        school: "School / University Name",
        role: "Quality Assurance Tester",
        specialties: [
            "Functional Testing",
            "System Verification",
            "Issue Identification",
            "Quality Assurance",
        ],
        contribution:
            "Responsible for quality assurance and system verification after features were developed. Tested SmartGuard functions, checked expected behavior, identified issues, and helped verify that completed features operated correctly.",
        initials: "RL",
        image: "/developers/reymark-laxa.png",
        icon: <FlaskConical className="size-[18px]" />,
    },
];

export default function DevelopersSection() {
    const reduceMotion = useReducedMotion();

    return (
        <section
            id="developers"
            className="relative overflow-hidden bg-[#07110D] px-5 py-24 text-white sm:px-8 lg:px-12 lg:py-32"
        >
            {/* =================================================
                BACKGROUND
            ================================================= */}

            <div className="pointer-events-none absolute inset-0">

                <div className="absolute left-1/2 top-0 h-px w-[74%] -translate-x-1/2 bg-gradient-to-r from-transparent via-[#34D399]/20 to-transparent" />

                <div className="absolute -left-[200px] top-[14%] size-[470px] rounded-full border border-[#34D399]/[0.035]" />

                <div className="absolute -right-[200px] bottom-[10%] size-[480px] rounded-full border border-white/[0.025]" />

                <div className="absolute left-[8%] top-[32%] size-[320px] rounded-full bg-[#10B981]/[0.025] blur-[110px]" />

                <div className="absolute bottom-[12%] right-[8%] size-[350px] rounded-full bg-[#34D399]/[0.018] blur-[120px]" />

            </div>

            <div className="relative mx-auto w-full max-w-[1320px]">

                {/* =================================================
                    HEADER
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                y: 24,
                            }
                    }
                    whileInView={{
                        opacity: 1,
                        y: 0,
                    }}
                    viewport={{
                        once: true,
                        amount: 0.35,
                    }}
                    transition={{
                        duration: 0.72,
                    }}
                    className="mx-auto max-w-[760px] text-center"
                >
                    <div className="inline-flex items-center gap-2">

                        <span className="h-px w-7 bg-[#34D399]" />

                        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4ADEA8]">
                            Project Team
                        </span>

                        <span className="h-px w-7 bg-[#34D399]" />

                    </div>

                    <h2 className="mt-5 text-[34px] font-semibold leading-[1.02] tracking-[-0.045em] text-white sm:text-[44px] lg:text-[52px]">
                        The people behind
                        <br />
                        SmartGuard.
                    </h2>

                    <p className="mx-auto mt-5 max-w-[660px] text-[13px] leading-7 text-white/48 sm:text-[14px]">
                        SmartGuard was developed through the combined work of
                        software development, hardware research, electronics,
                        engineering calculations, documentation and system
                        verification.
                    </p>
                </motion.div>

                {/* =================================================
                    DEVELOPERS
                ================================================= */}

                <div className="mt-16 space-y-8 lg:space-y-12">

                    {developers.map(
                        (
                            developer,
                            index,
                        ) => (
                            <DeveloperProfile
                                key={
                                    developer.number
                                }
                                developer={
                                    developer
                                }
                                reverse={
                                    index % 2 ===
                                    1
                                }
                                light={
                                    index % 2 ===
                                    0
                                }
                            />
                        ),
                    )}

                </div>

            </div>
        </section>
    );
}

/* ============================================================
   DEVELOPER PROFILE
============================================================ */

function DeveloperProfile({
    developer,
    reverse,
    light,
}: {
    developer: Developer;
    reverse: boolean;
    light: boolean;
}) {
    const reduceMotion = useReducedMotion();

    return (
        <motion.article
            initial={
                reduceMotion
                    ? false
                    : {
                        opacity: 0,
                        y: 36,
                    }
            }
            whileInView={{
                opacity: 1,
                y: 0,
            }}
            viewport={{
                once: true,
                amount: 0.15,
            }}
            transition={{
                duration: 0.75,
                ease: [
                    0.22,
                    1,
                    0.36,
                    1,
                ],
            }}
            whileHover={
                reduceMotion
                    ? undefined
                    : {
                        y: -5,
                    }
            }
            className={[
                "relative overflow-hidden rounded-[26px] border shadow-[0_24px_70px_rgba(0,0,0,0.12)]",
                light
                    ? "border-[#D7E1DD] bg-[#F7F9F8]"
                    : "border-[#34D399]/12 bg-[#0B2118]",
            ].join(" ")}
        >
            {/* =================================================
                DECORATIVE NUMBER
            ================================================= */}

            <div
                className={[
                    "absolute right-5 top-5 z-30 font-mono text-[8px] tracking-[0.14em]",
                    light
                        ? "text-[#84918C]"
                        : "text-white/24",
                ].join(" ")}
            >
                {developer.number}
            </div>

            <div
                className={[
                    "grid items-stretch",
                    reverse
                        ? "lg:grid-cols-[1.22fr_0.78fr]"
                        : "lg:grid-cols-[0.78fr_1.22fr]",
                ].join(" ")}
            >

                {/* =================================================
                    PHOTO SIDE
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                x: reverse
                                    ? 30
                                    : -30,
                            }
                    }
                    whileInView={{
                        opacity: 1,
                        x: 0,
                    }}
                    viewport={{
                        once: true,
                    }}
                    transition={{
                        delay: 0.1,
                        duration: 0.7,
                    }}
                    className={
                        reverse
                            ? "lg:order-2"
                            : ""
                    }
                >
                    <DeveloperPhoto
                        developer={
                            developer
                        }
                        light={
                            light
                        }
                    />
                </motion.div>

                {/* =================================================
                    INFORMATION SIDE
                ================================================= */}

                <motion.div
                    initial={
                        reduceMotion
                            ? false
                            : {
                                opacity: 0,
                                x: reverse
                                    ? -30
                                    : 30,
                            }
                    }
                    whileInView={{
                        opacity: 1,
                        x: 0,
                    }}
                    viewport={{
                        once: true,
                    }}
                    transition={{
                        delay: 0.16,
                        duration: 0.72,
                    }}
                    className={[
                        "flex flex-col justify-center p-6 sm:p-8 lg:p-10 xl:p-12",
                        reverse
                            ? "lg:order-1"
                            : "",
                    ].join(" ")}
                >

                    {/* NUMBER / ROLE */}

                    <div className="flex items-center gap-3">

                        <span
                            className={[
                                "font-mono text-[9px] font-semibold",
                                light
                                    ? "text-[#007A58]"
                                    : "text-[#4ADEA8]",
                            ].join(" ")}
                        >
                            {
                                developer.number
                            }
                        </span>

                        <span
                            className={[
                                "h-px w-6",
                                light
                                    ? "bg-[#007A58]/45"
                                    : "bg-[#34D399]/55",
                            ].join(" ")}
                        />

                        <span
                            className={[
                                "text-[8px] font-bold uppercase tracking-[0.15em]",
                                light
                                    ? "text-[#66736E]"
                                    : "text-white/38",
                            ].join(" ")}
                        >
                            {
                                developer.role
                            }
                        </span>

                    </div>

                    {/* NAME */}

                    <h3
                        className={[
                            "mt-6 text-[28px] font-semibold leading-none tracking-[-0.04em] sm:text-[34px] lg:text-[38px]",
                            light
                                ? "text-[#17211D]"
                                : "text-white",
                        ].join(" ")}
                    >
                        {developer.name}
                    </h3>

                    {/* NICKNAME */}

                    <p
                        className={[
                            "mt-2 text-[12px] font-semibold",
                            light
                                ? "text-[#007A58]"
                                : "text-[#4ADEA8]",
                        ].join(" ")}
                    >
                        “{developer.nickname}”
                    </p>

                    {/* SCHOOL */}

                    <div
                        className={[
                            "mt-7 border-t pt-5",
                            light
                                ? "border-[#DCE4E1]"
                                : "border-white/[0.07]",
                        ].join(" ")}
                    >

                        <p
                            className={[
                                "text-[8px] font-bold uppercase tracking-[0.14em]",
                                light
                                    ? "text-[#8A9691]"
                                    : "text-white/28",
                            ].join(" ")}
                        >
                            School / University
                        </p>

                        <p
                            className={[
                                "mt-2 text-[11px] font-semibold",
                                light
                                    ? "text-[#46544F]"
                                    : "text-white/68",
                            ].join(" ")}
                        >
                            {developer.school}
                        </p>

                    </div>

                    {/* ROLE */}

                    <div className="mt-5">

                        <p
                            className={[
                                "text-[8px] font-bold uppercase tracking-[0.14em]",
                                light
                                    ? "text-[#8A9691]"
                                    : "text-white/28",
                            ].join(" ")}
                        >
                            Role
                        </p>

                        <div className="mt-2 flex items-center gap-2.5">

                            <div
                                className={[
                                    "flex size-8 items-center justify-center rounded-[8px] border",
                                    light
                                        ? "border-[#CDE0D8] bg-[#E8F5F0] text-[#007A58]"
                                        : "border-[#34D399]/15 bg-[#0C281D] text-[#4ADEA8]",
                                ].join(" ")}
                            >
                                {developer.icon}
                            </div>

                            <p
                                className={[
                                    "text-[11px] font-semibold",
                                    light
                                        ? "text-[#46544F]"
                                        : "text-white/72",
                                ].join(" ")}
                            >
                                {developer.role}
                            </p>

                        </div>

                    </div>

                    {/* SPECIALTIES */}

                    <div className="mt-5 flex flex-wrap gap-2">

                        {developer.specialties.map(
                            (
                                specialty,
                            ) => (
                                <span
                                    key={
                                        specialty
                                    }
                                    className={[
                                        "rounded-full border px-3 py-1.5 text-[8px] font-medium",
                                        light
                                            ? "border-[#D6E1DC] bg-white text-[#66736E]"
                                            : "border-white/[0.075] bg-white/[0.035] text-white/44",
                                    ].join(" ")}
                                >
                                    {specialty}
                                </span>
                            ),
                        )}

                    </div>

                    {/* CONTRIBUTION */}

                    <div className="mt-7">

                        <p
                            className={[
                                "text-[8px] font-bold uppercase tracking-[0.14em]",
                                light
                                    ? "text-[#007A58]"
                                    : "text-[#4ADEA8]",
                            ].join(" ")}
                        >
                            Development Contribution
                        </p>

                        <p
                            className={[
                                "mt-3 max-w-[690px] text-[11px] leading-6 sm:text-[12px]",
                                light
                                    ? "text-[#66736E]"
                                    : "text-white/45",
                            ].join(" ")}
                        >
                            {developer.contribution}
                        </p>

                    </div>

                </motion.div>

            </div>
        </motion.article>
    );
}

/* ============================================================
   DEVELOPER PHOTO
============================================================ */

function DeveloperPhoto({
    developer,
    light,
}: {
    developer: Developer;
    light: boolean;
}) {
    const reduceMotion = useReducedMotion();

    return (
        <div
            className={[
                "relative h-full min-h-[360px] overflow-hidden lg:min-h-[500px]",
                light
                    ? "bg-[#E8F1ED]"
                    : "bg-[#0D1D17]",
            ].join(" ")}
        >

            {/* GRID */}

            <div
                className={[
                    "absolute inset-0",
                    light
                        ? "opacity-[0.18]"
                        : "opacity-[0.10]",
                ].join(" ")}
                style={{
                    backgroundImage:
                        light
                            ? "linear-gradient(rgba(0,122,88,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(0,122,88,0.12) 1px, transparent 1px)"
                            : "linear-gradient(rgba(52,211,153,0.13) 1px, transparent 1px), linear-gradient(90deg, rgba(52,211,153,0.13) 1px, transparent 1px)",
                    backgroundSize:
                        "34px 34px",
                }}
            />

            {/* AMBIENT LIGHT */}

            <div
                className={[
                    "absolute left-1/2 top-[42%] size-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[80px]",
                    light
                        ? "bg-[#10B981]/[0.08]"
                        : "bg-[#10B981]/[0.06]",
                ].join(" ")}
            />

            {/* ORBIT 1 */}

            <motion.div
                animate={
                    reduceMotion
                        ? undefined
                        : {
                            rotate: 360,
                        }
                }
                transition={{
                    duration: 26,
                    repeat: Infinity,
                    ease: "linear",
                }}
                className={[
                    "absolute left-1/2 top-[42%] size-[270px] -translate-x-1/2 -translate-y-1/2 rounded-full border",
                    light
                        ? "border-[#007A58]/10"
                        : "border-[#34D399]/10",
                ].join(" ")}
            />

            {/* ORBIT 2 */}

            <motion.div
                animate={
                    reduceMotion
                        ? undefined
                        : {
                            rotate: -360,
                        }
                }
                transition={{
                    duration: 34,
                    repeat: Infinity,
                    ease: "linear",
                }}
                className={[
                    "absolute left-1/2 top-[42%] size-[218px] -translate-x-1/2 -translate-y-1/2 rounded-full border",
                    light
                        ? "border-[#007A58]/7"
                        : "border-white/[0.055]",
                ].join(" ")}
            />

            {/* DEVELOPER PHOTO */}

            <motion.div
                whileHover={
                    reduceMotion
                        ? undefined
                        : {
                            scale: 1.025,
                        }
                }
                transition={{
                    duration: 0.3,
                }}
                className={[
                    "absolute left-1/2 top-[42%] size-[190px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border shadow-[0_24px_70px_rgba(0,0,0,0.18)] sm:size-[210px]",
                    light
                        ? "border-[#AFCFC2] bg-white"
                        : "border-[#34D399]/18 bg-[#10281E]",
                ].join(" ")}
            >
                <Image
                    src={
                        developer.image
                    }
                    alt={`${developer.name} — SmartGuard development team`}
                    fill
                    sizes="(min-width: 640px) 210px, 190px"
                    className="object-cover object-center"
                    onError={(
                        event,
                    ) => {
                        event.currentTarget.style.display =
                            "none";

                        const fallback =
                            event.currentTarget
                                .nextElementSibling as HTMLElement | null;

                        if (
                            fallback
                        ) {
                            fallback.style.display =
                                "flex";
                        }
                    }}
                />

                <div
                    className={[
                        "absolute inset-0 hidden items-center justify-center",
                        light
                            ? "bg-white text-[#007A58]"
                            : "bg-[#10281E] text-[#6BE6B5]",
                    ].join(" ")}
                    aria-hidden="true"
                >
                    <span className="text-[38px] font-semibold tracking-[-0.06em]">
                        {developer.initials}
                    </span>
                </div>
            </motion.div>

            {/* PHOTO LABEL */}

            <div className="absolute left-1/2 top-[calc(42%+135px)] -translate-x-1/2">

                <div
                    className={[
                        "flex items-center gap-2 rounded-full border px-3 py-2 backdrop-blur-md",
                        light
                            ? "border-[#C8D8D1] bg-white/85"
                            : "border-white/[0.07] bg-[#08140F]/85",
                    ].join(" ")}
                >

                    <span className="size-1.5 rounded-full bg-[#34D399]" />

                    <span
                        className={[
                            "whitespace-nowrap text-[7px] font-semibold uppercase tracking-[0.14em]",
                            light
                                ? "text-[#66736E]"
                                : "text-white/38",
                        ].join(" ")}
                    >
                        SmartGuard Development Team
                    </span>

                </div>

            </div>

            {/* BOTTOM */}

            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between">

                <div>

                    <p
                        className={[
                            "font-mono text-[8px]",
                            light
                                ? "text-[#82908A]"
                                : "text-white/25",
                        ].join(" ")}
                    >
                        DEV_{developer.number}
                    </p>

                    <p
                        className={[
                            "mt-1 text-[9px] font-semibold",
                            light
                                ? "text-[#46544F]"
                                : "text-white/50",
                        ].join(" ")}
                    >
                        {developer.name}
                    </p>

                </div>

                <ShieldCheck
                    className={[
                        "size-[18px]",
                        light
                            ? "text-[#007A58]/65"
                            : "text-[#34D399]/55",
                    ].join(" ")}
                />

            </div>

        </div>
    );
}
