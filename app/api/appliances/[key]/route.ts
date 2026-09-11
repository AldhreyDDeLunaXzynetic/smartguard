import {
    getApplianceLabel,
    isApplianceImageKey,
} from "@/lib/appliance-images";


export const runtime =
    "nodejs";


function escapeXml(
    value: string,
) {

    return value
        .replaceAll(
            "&",
            "&amp;",
        )
        .replaceAll(
            "<",
            "&lt;",
        )
        .replaceAll(
            ">",
            "&gt;",
        )
        .replaceAll(
            '"',
            "&quot;",
        )
        .replaceAll(
            "'",
            "&apos;",
        );

}


function applianceDrawing(
    key: string,
) {

    switch (key) {

        case "rice-cooker":

            return `
                <rect x="84" y="92" width="152" height="112" rx="30" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <path d="M105 95 Q160 55 215 95" fill="#E8F7F1" stroke="#0E7658" stroke-width="7"/>
                <rect x="118" y="124" width="84" height="16" rx="8" fill="#D8EAE3"/>
                <circle cx="160" cy="171" r="9" fill="#18A979"/>
            `;


        case "electric-fan":

            return `
                <circle cx="160" cy="118" r="72" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <circle cx="160" cy="118" r="14" fill="#0E7658"/>
                <path d="M160 104 C190 55 224 67 208 99 C196 122 173 125 160 118 Z" fill="#91D9C0"/>
                <path d="M148 123 C99 142 101 178 137 171 C164 166 170 142 160 118 Z" fill="#91D9C0"/>
                <path d="M168 124 C188 171 224 169 217 133 C211 106 185 100 160 118 Z" fill="#91D9C0"/>
                <rect x="153" y="190" width="14" height="54" rx="7" fill="#0E7658"/>
                <rect x="116" y="238" width="88" height="12" rx="6" fill="#0E7658"/>
            `;


        case "refrigerator":

            return `
                <rect x="100" y="42" width="120" height="206" rx="18" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <path d="M100 122 H220" stroke="#0E7658" stroke-width="6"/>
                <rect x="190" y="70" width="8" height="30" rx="4" fill="#18A979"/>
                <rect x="190" y="145" width="8" height="48" rx="4" fill="#18A979"/>
            `;


        case "television":

            return `
                <rect x="55" y="60" width="210" height="142" rx="18" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <rect x="73" y="78" width="174" height="106" rx="8" fill="#DDF5EC"/>
                <path d="M125 226 H195" stroke="#0E7658" stroke-width="8" stroke-linecap="round"/>
                <path d="M143 202 L132 226 M177 202 L188 226" stroke="#0E7658" stroke-width="7"/>
            `;


        case "air-conditioner":

            return `
                <rect x="48" y="78" width="224" height="102" rx="24" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <path d="M72 140 H248" stroke="#91D9C0" stroke-width="8" stroke-linecap="round"/>
                <path d="M96 165 C96 205 78 202 78 226" stroke="#18A979" stroke-width="6" stroke-linecap="round"/>
                <path d="M160 165 C160 205 142 202 142 226" stroke="#18A979" stroke-width="6" stroke-linecap="round"/>
                <path d="M224 165 C224 205 206 202 206 226" stroke="#18A979" stroke-width="6" stroke-linecap="round"/>
            `;


        case "washing-machine":

            return `
                <rect x="87" y="44" width="146" height="206" rx="18" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <circle cx="160" cy="155" r="52" fill="#DDF5EC" stroke="#0E7658" stroke-width="7"/>
                <circle cx="160" cy="155" r="35" fill="#BCE8D8"/>
                <circle cx="115" cy="76" r="7" fill="#18A979"/>
                <rect x="138" y="69" width="64" height="14" rx="7" fill="#D8EAE3"/>
            `;


        case "microwave":

            return `
                <rect x="54" y="78" width="212" height="132" rx="18" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <rect x="73" y="97" width="134" height="94" rx="10" fill="#DDF5EC"/>
                <circle cx="235" cy="111" r="8" fill="#18A979"/>
                <circle cx="235" cy="143" r="8" fill="#91D9C0"/>
                <circle cx="235" cy="175" r="8" fill="#91D9C0"/>
            `;


        case "computer":

            return `
                <rect x="49" y="58" width="170" height="120" rx="14" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <rect x="67" y="76" width="134" height="84" rx="5" fill="#DDF5EC"/>
                <path d="M110 204 H158" stroke="#0E7658" stroke-width="8"/>
                <path d="M134 178 V204" stroke="#0E7658" stroke-width="8"/>
                <rect x="232" y="67" width="42" height="140" rx="10" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <circle cx="253" cy="91" r="6" fill="#18A979"/>
            `;


        case "laptop":

            return `
                <rect x="74" y="54" width="172" height="126" rx="14" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <rect x="90" y="70" width="140" height="94" rx="6" fill="#DDF5EC"/>
                <path d="M48 207 H272 L248 234 H72 Z" fill="#FFFFFF" stroke="#0E7658" stroke-width="7" stroke-linejoin="round"/>
            `;


        case "electric-kettle":

            return `
                <path d="M110 82 H190 C213 82 226 98 226 124 V205 H98 V124 C98 100 104 89 110 82 Z" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <path d="M194 105 C262 92 264 202 218 205" fill="none" stroke="#0E7658" stroke-width="10" stroke-linecap="round"/>
                <path d="M108 83 L89 64 H166" fill="none" stroke="#0E7658" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
                <circle cx="162" cy="180" r="8" fill="#18A979"/>
            `;


        case "coffee-maker":

            return `
                <rect x="82" y="48" width="128" height="172" rx="18" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <rect x="104" y="70" width="84" height="52" rx="8" fill="#DDF5EC"/>
                <path d="M118 147 H178 V202 H118 Z" fill="#E9F8F2" stroke="#0E7658" stroke-width="6"/>
                <path d="M178 158 H195 C215 158 215 191 195 191 H178" fill="none" stroke="#0E7658" stroke-width="6"/>
                <path d="M140 132 V145 M158 132 V145" stroke="#18A979" stroke-width="6" stroke-linecap="round"/>
            `;


        case "iron":

            return `
                <path d="M64 196 C99 127 140 91 208 68 C227 62 241 76 235 95 L207 196 Z" fill="#FFFFFF" stroke="#0E7658" stroke-width="7" stroke-linejoin="round"/>
                <path d="M123 119 C146 76 193 69 220 83" fill="none" stroke="#0E7658" stroke-width="10" stroke-linecap="round"/>
                <path d="M70 217 H221" stroke="#18A979" stroke-width="8" stroke-linecap="round"/>
            `;


        case "electric-stove":

            return `
                <rect x="62" y="69" width="196" height="146" rx="18" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <circle cx="118" cy="120" r="30" fill="#DDF5EC" stroke="#18A979" stroke-width="6"/>
                <circle cx="202" cy="120" r="30" fill="#DDF5EC" stroke="#18A979" stroke-width="6"/>
                <circle cx="118" cy="177" r="7" fill="#0E7658"/>
                <circle cx="160" cy="177" r="7" fill="#0E7658"/>
                <circle cx="202" cy="177" r="7" fill="#0E7658"/>
            `;


        case "lamp":

            return `
                <path d="M108 72 H212 L236 130 H84 Z" fill="#DDF5EC" stroke="#0E7658" stroke-width="7" stroke-linejoin="round"/>
                <path d="M160 130 V216" stroke="#0E7658" stroke-width="9" stroke-linecap="round"/>
                <path d="M115 230 H205" stroke="#0E7658" stroke-width="12" stroke-linecap="round"/>
                <circle cx="160" cy="130" r="10" fill="#18A979"/>
            `;


        case "charger":

            return `
                <rect x="96" y="73" width="128" height="125" rx="24" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <path d="M131 73 V47 M189 73 V47" stroke="#0E7658" stroke-width="9" stroke-linecap="round"/>
                <path d="M167 103 L135 151 H158 L150 180 L187 131 H163 Z" fill="#18A979"/>
            `;


        case "smart-plug":

            return `
                <rect x="100" y="54" width="120" height="178" rx="32" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <circle cx="160" cy="126" r="38" fill="#DDF5EC" stroke="#0E7658" stroke-width="6"/>
                <circle cx="147" cy="121" r="5" fill="#0E7658"/>
                <circle cx="173" cy="121" r="5" fill="#0E7658"/>
                <path d="M160 132 V149" stroke="#0E7658" stroke-width="6" stroke-linecap="round"/>
                <circle cx="160" cy="194" r="8" fill="#18A979"/>
            `;


        default:

            return `
                <rect x="105" y="61" width="110" height="166" rx="28" fill="#FFFFFF" stroke="#0E7658" stroke-width="7"/>
                <circle cx="160" cy="130" r="36" fill="#DDF5EC"/>
                <path d="M144 116 V145 M176 116 V145" stroke="#0E7658" stroke-width="8" stroke-linecap="round"/>
                <path d="M160 145 V167" stroke="#0E7658" stroke-width="8" stroke-linecap="round"/>
            `;

    }

}


export async function GET(
    request: Request,

    context: {
        params:
        Promise<{
            key: string;
        }>;
    },
) {

    const {
        key:
        rawKey,
    } =
        await context.params;


    const key =
        isApplianceImageKey(
            rawKey,
        )
            ? rawKey
            : "other";


    const label =
        escapeXml(
            getApplianceLabel(
                key,
            ),
        );


    const drawing =
        applianceDrawing(
            key,
        );


    const svg =
        `
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 320 320"
            width="320"
            height="320"
        >

            <defs>

                <linearGradient
                    id="background"
                    x1="0"
                    y1="0"
                    x2="1"
                    y2="1"
                >
                    <stop
                        offset="0%"
                        stop-color="#F3FBF8"
                    />

                    <stop
                        offset="100%"
                        stop-color="#E5F5EF"
                    />
                </linearGradient>

            </defs>


            <rect
                width="320"
                height="320"
                rx="36"
                fill="url(#background)"
            />


            ${drawing}


            <text
                x="160"
                y="287"
                text-anchor="middle"
                font-family="Arial, Helvetica, sans-serif"
                font-size="16"
                font-weight="700"
                fill="#315247"
            >
                ${label}
            </text>

        </svg>
        `.trim();


    return new Response(
        svg,
        {
            status:
                200,

            headers: {

                "Content-Type":
                    "image/svg+xml; charset=utf-8",

                "Cache-Control":
                    "public, max-age=31536000, immutable",

                "X-Content-Type-Options":
                    "nosniff",

            },
        },
    );

}
