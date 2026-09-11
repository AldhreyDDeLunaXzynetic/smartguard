/*
 * ============================================================
 * SMARTGUARD APPLIANCE IMAGE CATALOG
 * ============================================================
 */


export type ApplianceImageKey =
    | "rice-cooker"
    | "electric-fan"
    | "refrigerator"
    | "television"
    | "air-conditioner"
    | "washing-machine"
    | "microwave"
    | "computer"
    | "laptop"
    | "electric-kettle"
    | "coffee-maker"
    | "iron"
    | "electric-stove"
    | "lamp"
    | "charger"
    | "smart-plug"
    | "other";


export type ApplianceOption = {
    key:
    ApplianceImageKey;

    label:
    string;
};


export const APPLIANCE_OPTIONS:
    ApplianceOption[] = [

        {
            key:
                "rice-cooker",

            label:
                "Rice Cooker",
        },

        {
            key:
                "electric-fan",

            label:
                "Electric Fan",
        },

        {
            key:
                "refrigerator",

            label:
                "Refrigerator",
        },

        {
            key:
                "television",

            label:
                "Television",
        },

        {
            key:
                "air-conditioner",

            label:
                "Air Conditioner",
        },

        {
            key:
                "washing-machine",

            label:
                "Washing Machine",
        },

        {
            key:
                "microwave",

            label:
                "Microwave",
        },

        {
            key:
                "computer",

            label:
                "Desktop Computer",
        },

        {
            key:
                "laptop",

            label:
                "Laptop",
        },

        {
            key:
                "electric-kettle",

            label:
                "Electric Kettle",
        },

        {
            key:
                "coffee-maker",

            label:
                "Coffee Maker",
        },

        {
            key:
                "iron",

            label:
                "Electric Iron",
        },

        {
            key:
                "electric-stove",

            label:
                "Electric Stove",
        },

        {
            key:
                "lamp",

            label:
                "Lamp / Light",
        },

        {
            key:
                "charger",

            label:
                "Charger",
        },

        {
            key:
                "smart-plug",

            label:
                "SmartGuard Plug",
        },

        {
            key:
                "other",

            label:
                "Other Appliance",
        },

    ];


/*
 * ============================================================
 * NORMALIZATION
 * ============================================================
 */

function normalizeName(
    value: string,
) {

    return value
        .trim()
        .toLowerCase()
        .replace(
            /[_-]+/g,
            " ",
        )
        .replace(
            /\s+/g,
            " ",
        );

}


/*
 * ============================================================
 * VALIDATION
 * ============================================================
 */

export function isApplianceImageKey(
    value:
        string,
): value is ApplianceImageKey {

    return APPLIANCE_OPTIONS.some(
        (
            option,
        ) =>
            option.key ===
            value,
    );

}


/*
 * ============================================================
 * AUTOMATIC DETECTION
 * ============================================================
 */

export function detectApplianceImage(
    name: string,
): ApplianceImageKey {

    const value =
        normalizeName(
            name,
        );


    if (
        value.includes(
            "rice cooker",
        ) ||
        value.includes(
            "ricecooker",
        )
    ) {

        return "rice-cooker";

    }


    if (
        value.includes(
            "electric fan",
        ) ||
        value ===
        "fan" ||
        value.includes(
            "stand fan",
        ) ||
        value.includes(
            "desk fan",
        ) ||
        value.includes(
            "ceiling fan",
        )
    ) {

        return "electric-fan";

    }


    if (
        value.includes(
            "refrigerator",
        ) ||
        value.includes(
            "fridge",
        )
    ) {

        return "refrigerator";

    }


    if (
        value.includes(
            "television",
        ) ||
        value.includes(
            "smart tv",
        ) ||
        value ===
        "tv" ||
        value.endsWith(
            " tv",
        )
    ) {

        return "television";

    }


    if (
        value.includes(
            "air conditioner",
        ) ||
        value.includes(
            "aircon",
        ) ||
        value ===
        "ac"
    ) {

        return "air-conditioner";

    }


    if (
        value.includes(
            "washing machine",
        ) ||
        value.includes(
            "washer",
        )
    ) {

        return "washing-machine";

    }


    if (
        value.includes(
            "microwave",
        )
    ) {

        return "microwave";

    }


    if (
        value.includes(
            "desktop",
        ) ||
        value.includes(
            "computer",
        ) ||
        value ===
        "pc"
    ) {

        return "computer";

    }


    if (
        value.includes(
            "laptop",
        )
    ) {

        return "laptop";

    }


    if (
        value.includes(
            "kettle",
        )
    ) {

        return "electric-kettle";

    }


    if (
        value.includes(
            "coffee maker",
        ) ||
        value.includes(
            "coffee machine",
        )
    ) {

        return "coffee-maker";

    }


    if (
        value.includes(
            "iron",
        )
    ) {

        return "iron";

    }


    if (
        value.includes(
            "electric stove",
        ) ||
        value.includes(
            "induction",
        ) ||
        value.includes(
            "hot plate",
        )
    ) {

        return "electric-stove";

    }


    if (
        value.includes(
            "lamp",
        ) ||
        value.includes(
            "light",
        )
    ) {

        return "lamp";

    }


    if (
        value.includes(
            "charger",
        )
    ) {

        return "charger";

    }


    if (
        value.includes(
            "smartguard",
        ) ||
        value.includes(
            "smart plug",
        )
    ) {

        return "smart-plug";

    }


    return "other";

}


/*
 * ============================================================
 * LABEL
 * ============================================================
 */

export function getApplianceLabel(
    key:
        string |
        null |
        undefined,
) {

    const option =
        APPLIANCE_OPTIONS.find(
            (
                item,
            ) =>
                item.key ===
                key,
        );


    return option
        ?.label ??
        "Other Appliance";

}


/*
 * ============================================================
 * BUILT-IN IMAGE URL
 *
 * Built-in images are generated by:
 *
 * /api/appliances/[key]
 * ============================================================
 */

export function getBuiltInApplianceImageUrl(
    key:
        string |
        null |
        undefined,
) {

    const safeKey =
        key &&
            isApplianceImageKey(
                key,
            )
            ? key
            : "other";


    return `/api/appliances/${safeKey}`;

}