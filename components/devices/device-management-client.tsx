"use client";

/* eslint-disable @next/next/no-img-element */

import {
    ChangeEvent,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import {
    CheckCircle2,
    Crown,
    Edit3,
    Eye,
    ImageIcon,
    Loader2,
    MapPin,
    Save,
    ShieldCheck,
    Trash2,
    Upload,
    Users,
    X,
} from "lucide-react";

import {
    useRouter,
} from "next/navigation";

import DeviceAccessManager from "@/components/devices/device-access-manager";

import {
    APPLIANCE_OPTIONS,
    detectApplianceImage,
    getApplianceLabel,
    getBuiltInApplianceImageUrl,
} from "@/lib/appliance-images";


export type ManagedDevice = {

    id:
    string;

    pairing_id:
    string |
    null;

    device_code:
    string;

    name:
    string;

    location:
    string |
    null;

    appliance_type:
    string |
    null;

    image_mode:
    string;

    image_key:
    string |
    null;

    custom_image_path:
    string |
    null;

    custom_image_url:
    string |
    null;

    safety_state:
    string;

    relay_on:
    boolean;

    last_seen:
    string |
    null;

    access_role:
    "owner" |
    "viewer";

    is_primary_owner:
    boolean;

};


type Props = {

    initialDevices:
    ManagedDevice[];

};


let memoryCachedManagedDevices: ManagedDevice[] | null = null;

export default function DeviceManagementClient({
    initialDevices,
}: Props) {

    const [
        devices,
        setDevices,
    ] =
        useState<
            ManagedDevice[]
        >(() => {
            if (initialDevices && initialDevices.length > 0) {
                return initialDevices;
            }
            return memoryCachedManagedDevices ?? [];
        });

    const [prevInitialDevices, setPrevInitialDevices] = useState(initialDevices);
    if (prevInitialDevices !== initialDevices) {
        setPrevInitialDevices(initialDevices);
        setDevices(initialDevices);
    }

    useEffect(() => {
        memoryCachedManagedDevices = devices;
    }, [devices]);


    const [
        statusBanner,
        setStatusBanner,
    ] = useState("");


    function updateDevice(
        updated:
            ManagedDevice,
    ) {

        setDevices(
            (
                current,
            ) =>
                current.map(
                    (
                        item,
                    ) =>
                        item.id ===
                            updated.id
                            ? updated
                            : item,
                ),
        );

    }

    function removeDevice(
        deviceId: string,
        message: string,
    ) {
        setDevices((current) => {
            const next = current.filter((item) => item.id !== deviceId);
            memoryCachedManagedDevices = next;
            return next;
        });
        setStatusBanner(message);
    }


    return (
        <div className="space-y-4">

            {statusBanner ? (
                <div className="flex items-start justify-between gap-3 rounded-[12px] border border-[#A7E4CF] bg-[#ECFDF7] px-4 py-3 text-[12px] text-[#00664A]">
                    <div className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                        <span>{statusBanner}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setStatusBanner("")}
                        className="text-[#00664A]/70 hover:text-[#00664A]"
                        aria-label="Dismiss message"
                    >
                        <X className="size-4" />
                    </button>
                </div>
            ) : null}

            {devices.map(
                (
                    device,
                ) => (

                    <DeviceCard
                        key={
                            device.id
                        }
                        device={
                            device
                        }
                        onUpdated={
                            updateDevice
                        }
                        onDeleted={
                            removeDevice
                        }
                    />

                ),
            )}

        </div>
    );

}


type DeviceCardProps = {

    device:
    ManagedDevice;

    onUpdated:
    (
        device:
            ManagedDevice,
    ) =>
        void;

    onDeleted:
    (
        deviceId: string,
        message: string,
    ) =>
        void;

};


function DeviceCard({
    device,
    onUpdated,
    onDeleted,
}: DeviceCardProps) {

    const router =
        useRouter();


    const fileInputRef =
        useRef<HTMLInputElement>(
            null,
        );


    const [
        editing,
        setEditing,
    ] =
        useState(
            false,
        );

    const [
        showAccessManager,
        setShowAccessManager,
    ] =
        useState(
            false,
        );


    const [
        saving,
        setSaving,
    ] =
        useState(
            false,
        );


    const [
        uploading,
        setUploading,
    ] =
        useState(
            false,
        );


    const [
        deletingImage,
        setDeletingImage,
    ] =
        useState(
            false,
        );


    const [
        name,
        setName,
    ] =
        useState(
            device.name,
        );


    const [
        location,
        setLocation,
    ] =
        useState(
            device.location ??
            "",
        );


    const [
        imageMode,
        setImageMode,
    ] =
        useState<
            "auto" |
            "builtin" |
            "custom"
        >(
            device.image_mode ===
                "builtin"
                ? "builtin"
                : device.image_mode ===
                    "custom"
                    ? "custom"
                    : "auto",
        );


    const [
        imageKey,
        setImageKey,
    ] =
        useState(
            device.image_key ??
            detectApplianceImage(
                device.name,
            ),
        );


    const [
        customImageUrl,
        setCustomImageUrl,
    ] =
        useState<
            string |
            null
        >(
            device.custom_image_url,
        );


    const [
        errorMessage,
        setErrorMessage,
    ] =
        useState(
            "",
        );


    const [
        successMessage,
        setSuccessMessage,
    ] =
        useState(
            "",
        );

    const [
        confirmingDelete,
        setConfirmingDelete,
    ] = useState(false);

    const [
        deletingDevice,
        setDeletingDevice,
    ] = useState(false);

    async function handleDeleteDevice() {
        setDeletingDevice(true);
        setErrorMessage("");
        setSuccessMessage("");

        try {
            const res = await fetch(`/api/devices/${device.id}`, {
                method: "DELETE",
            });
            const data = await res.json().catch(() => null);

            if (!res.ok) {
                setErrorMessage(
                    data?.error ?? "Unable to delete this SmartGuard device.",
                );
                return;
            }

            setConfirmingDelete(false);
            onDeleted(
                device.id,
                data?.message ?? `${device.name} removed from your account.`,
            );
            router.refresh();
        } catch (err) {
            console.error("SmartGuard delete device failed:", err);
            setErrorMessage("Network error while deleting device.");
        } finally {
            setDeletingDevice(false);
        }
    }


    const [prevDevice, setPrevDevice] = useState(device);
    if (!editing && prevDevice !== device) {
        setPrevDevice(device);
        setName(device.name);
        setLocation(device.location ?? "");
        setImageMode(
            device.image_mode === "builtin"
                ? "builtin"
                : device.image_mode === "custom"
                    ? "custom"
                    : "auto",
        );
        setImageKey(
            device.image_key ??
            detectApplianceImage(device.name),
        );
        setCustomImageUrl(device.custom_image_url);
    }


    const isOwner =
        device.access_role ===
        "owner";


    /*
     * ========================================================
     * IMAGE PREVIEW
     * ========================================================
     */

    const automaticKey =
        useMemo(
            () =>
                detectApplianceImage(
                    name,
                ),
            [
                name,
            ],
        );


    const selectedBuiltinKey =
        imageMode ===
            "auto"
            ? automaticKey
            : imageKey;


    const builtinImageUrl =
        getBuiltInApplianceImageUrl(
            selectedBuiltinKey,
        );


    const displayedImageUrl =
        imageMode ===
            "custom" &&
            customImageUrl
            ? customImageUrl
            : builtinImageUrl;


    /*
     * ========================================================
     * CANCEL
     * ========================================================
     */

    function cancelEditing() {

        setEditing(
            false,
        );


        setName(
            device.name,
        );


        setLocation(
            device.location ??
            "",
        );


        setImageMode(
            device.image_mode ===
                "builtin"
                ? "builtin"
                : device.image_mode ===
                    "custom"
                    ? "custom"
                    : "auto",
        );


        setImageKey(
            device.image_key ??
            detectApplianceImage(
                device.name,
            ),
        );


        setCustomImageUrl(
            device.custom_image_url,
        );


        setErrorMessage(
            "",
        );


        setSuccessMessage(
            "",
        );

    }


    /*
     * ========================================================
     * SAVE DEVICE SETTINGS
     * ========================================================
     */

    async function saveChanges() {

        setSaving(
            true,
        );


        setErrorMessage(
            "",
        );


        setSuccessMessage(
            "",
        );


        try {

            const response =
                await fetch(
                    `/api/devices/${device.id}`,
                    {
                        method:
                            "PATCH",

                        headers: {
                            "Content-Type":
                                "application/json",
                        },

                        body:
                            JSON.stringify({
                                name,
                                location,
                                imageMode,
                                imageKey,
                            }),
                    },
                );


            const result =
                await response
                    .json()
                    .catch(
                        () =>
                            null,
                    );


            if (
                !response.ok
            ) {

                setErrorMessage(
                    result
                        ?.error ??
                    "Unable to save device settings.",
                );


                return;

            }


            const updated:
                ManagedDevice = {

                ...device,

                ...result.device,

                custom_image_url:
                    customImageUrl,

                access_role:
                    device.access_role,

                is_primary_owner:
                    device.is_primary_owner,

            };


            onUpdated(
                updated,
            );


            setImageMode(
                result
                    .device
                    .image_mode,
            );


            setImageKey(
                result
                    .device
                    .image_key ??
                automaticKey,
            );


            setSuccessMessage(
                "Device settings saved.",
            );


            setEditing(
                false,
            );


            router.refresh();

        } catch (
        error
        ) {

            console.error(
                "SmartGuard device settings:",
                error,
            );


            setErrorMessage(
                "Unable to connect to SmartGuard.",
            );

        } finally {

            setSaving(
                false,
            );

        }

    }


    /*
     * ========================================================
     * CUSTOM IMAGE UPLOAD
     * ========================================================
     */

    async function handleImageSelected(
        event:
            ChangeEvent<HTMLInputElement>,
    ) {

        const file =
            event
                .target
                .files
            ?.[0];


        event.target.value =
            "";


        if (!file) {

            return;

        }


        setErrorMessage(
            "",
        );


        setSuccessMessage(
            "",
        );


        if (
            ![
                "image/jpeg",
                "image/png",
                "image/webp",
            ].includes(
                file.type,
            )
        ) {

            setErrorMessage(
                "Use a JPG, PNG, or WebP image.",
            );


            return;

        }


        if (
            file.size >
            4 * 1024 * 1024
        ) {

            setErrorMessage(
                "The image must be 4 MB or smaller.",
            );


            return;

        }


        setUploading(
            true,
        );


        try {

            const formData =
                new FormData();


            formData.append(
                "file",
                file,
            );


            const response =
                await fetch(
                    `/api/devices/${device.id}/image`,
                    {
                        method:
                            "POST",

                        body:
                            formData,
                    },
                );


            const result =
                await response
                    .json()
                    .catch(
                        () =>
                            null,
                    );


            if (
                !response.ok
            ) {

                setErrorMessage(
                    result
                        ?.error ??
                    "Unable to upload the appliance image.",
                );


                return;

            }


            const newUrl =
                result
                    ?.customImageUrl ??
                null;


            setCustomImageUrl(
                newUrl,
            );


            setImageMode(
                "custom",
            );


            const updated:
                ManagedDevice = {

                ...device,

                ...result.device,

                custom_image_url:
                    newUrl,

                access_role:
                    device.access_role,

                is_primary_owner:
                    device.is_primary_owner,

            };


            onUpdated(
                updated,
            );


            setSuccessMessage(
                "Custom appliance image uploaded.",
            );


            router.refresh();

        } catch (
        error
        ) {

            console.error(
                "SmartGuard image upload:",
                error,
            );


            setErrorMessage(
                "Unable to connect to SmartGuard while uploading the image.",
            );

        } finally {

            setUploading(
                false,
            );

        }

    }


    /*
     * ========================================================
     * DELETE CUSTOM IMAGE
     * ========================================================
     */

    async function removeCustomImage() {

        setDeletingImage(
            true,
        );


        setErrorMessage(
            "",
        );


        setSuccessMessage(
            "",
        );


        try {

            const response =
                await fetch(
                    `/api/devices/${device.id}/image`,
                    {
                        method:
                            "DELETE",
                    },
                );


            const result =
                await response
                    .json()
                    .catch(
                        () =>
                            null,
                    );


            if (
                !response.ok
            ) {

                setErrorMessage(
                    result
                        ?.error ??
                    "Unable to remove the custom image.",
                );


                return;

            }


            const automatic =
                detectApplianceImage(
                    result
                        .device
                        .name,
                );


            setCustomImageUrl(
                null,
            );


            setImageMode(
                "auto",
            );


            setImageKey(
                automatic,
            );


            const updated:
                ManagedDevice = {

                ...device,

                ...result.device,

                custom_image_url:
                    null,

                access_role:
                    device.access_role,

                is_primary_owner:
                    device.is_primary_owner,

            };


            onUpdated(
                updated,
            );


            setSuccessMessage(
                "Custom image removed. Automatic appliance image restored.",
            );


            router.refresh();

        } catch (
        error
        ) {

            console.error(
                "SmartGuard image removal:",
                error,
            );


            setErrorMessage(
                "Unable to connect to SmartGuard.",
            );

        } finally {

            setDeletingImage(
                false,
            );

        }

    }


    return (
        <section className="overflow-hidden rounded-[16px] border border-[#D9E1DE] bg-white">

            {/* =================================================
                HEADER
            ================================================= */}

            <div className="flex flex-col gap-4 border-b border-[#E4EAE7] px-5 py-5 sm:flex-row sm:items-start sm:justify-between">

                <div className="flex min-w-0 items-start gap-4">

                    <div className="size-[76px] shrink-0 overflow-hidden rounded-[14px] border border-[#D9E1DE] bg-[#F3F8F6]">

                        <img
                            src={
                                device.image_mode ===
                                    "custom" &&
                                    device.custom_image_url
                                    ? device.custom_image_url
                                    : getBuiltInApplianceImageUrl(
                                        device.image_key ??
                                        detectApplianceImage(
                                            device.name,
                                        ),
                                    )
                            }
                            alt={
                                `${device.name} appliance`
                            }
                            className="size-full object-cover"
                        />

                    </div>


                    <div className="min-w-0 pt-1">

                        <div className="flex flex-wrap items-center gap-2">

                            <h2 className="truncate text-[15px] font-semibold text-[#17211D]">
                                {
                                    device.name
                                }
                            </h2>


                            {device.is_primary_owner ? (

                                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF7D6] px-2 py-1 text-[10px] font-semibold text-[#8A6412]">

                                    <Crown className="size-3" />

                                    Primary Owner

                                </span>

                            ) : device.access_role ===
                                "owner" ? (

                                <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF7F2] px-2 py-1 text-[10px] font-semibold text-[#007A58]">

                                    <ShieldCheck className="size-3" />

                                    Owner

                                </span>

                            ) : (

                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F2F5F4] px-2 py-1 text-[10px] font-semibold text-[#66736E]">

                                    <Eye className="size-3" />

                                    Viewer

                                </span>

                            )}

                        </div>


                        <p className="mt-1 text-[11px] text-[#82938C]">

                            Device ID:{" "}

                            {
                                device.pairing_id ??
                                device.device_code
                            }

                        </p>


                        <p className="mt-1 text-[11px] text-[#66736E]">
                            {
                                getApplianceLabel(
                                    device.image_key ??
                                    detectApplianceImage(
                                        device.name,
                                    ),
                                )
                            }
                        </p>

                    </div>

                </div>


                {!editing ? (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setShowAccessManager((prev) => !prev);
                                setConfirmingDelete(false);
                            }}
                            className={`inline-flex h-9 items-center justify-center gap-2 rounded-[9px] border px-3 text-[12px] font-semibold transition ${
                                showAccessManager
                                    ? "border-[#007A58] bg-[#ECFDF7] text-[#007A58]"
                                    : "border-[#D9E1DE] bg-white text-[#33413C] hover:bg-[#F7F9F8]"
                            }`}
                        >
                            <Users className="size-4" />
                            <span>Share & Access</span>
                        </button>

                        {isOwner ? (
                            <button
                                type="button"
                                onClick={() => {
                                    setName(
                                        device.name,
                                    );
                                    setLocation(
                                        device.location ??
                                        "",
                                    );
                                    setImageMode(
                                        device.image_mode ===
                                            "builtin"
                                            ? "builtin"
                                            : device.image_mode ===
                                                "custom"
                                                ? "custom"
                                                : "auto",
                                    );
                                    setImageKey(
                                        device.image_key ??
                                        detectApplianceImage(
                                            device.name,
                                        ),
                                    );
                                    setCustomImageUrl(
                                        device.custom_image_url,
                                    );
                                    setEditing(
                                        true,
                                    );
                                    setShowAccessManager(false);
                                    setConfirmingDelete(false);
                                    setSuccessMessage(
                                        "",
                                    );
                                    setErrorMessage(
                                        "",
                                    );
                                }}
                                className="inline-flex h-9 items-center justify-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-white px-3 text-[12px] font-semibold text-[#33413C] transition hover:bg-[#F7F9F8]"
                            >
                                <Edit3 className="size-4" />
                                <span>Edit Device</span>
                            </button>
                        ) : null}

                        <button
                            type="button"
                            onClick={() => {
                                setConfirmingDelete((prev) => !prev);
                                setShowAccessManager(false);
                                setErrorMessage("");
                            }}
                            className={`inline-flex h-9 items-center justify-center gap-2 rounded-[9px] border px-3 text-[12px] font-semibold transition ${
                                confirmingDelete
                                    ? "border-[#D9534F] bg-[#FFF1F1] text-[#8B2020]"
                                    : "border-[#F1C6C6] bg-white text-[#8B2020] hover:bg-[#FFF6F6]"
                            }`}
                        >
                            <Trash2 className="size-4" />
                            <span>
                                {device.is_primary_owner
                                    ? "Delete Device"
                                    : "Leave Device"}
                            </span>
                        </button>
                    </div>
                ) : null}

            </div>


            {/* =================================================
                BODY
            ================================================= */}

            <div className="p-5">

                {!editing ? (
                    <>
                        <div className="grid gap-4 md:grid-cols-3">

                            <InfoBox
                                title="Location"
                                value={
                                    device.location ||
                                    "Not set"
                                }
                            />


                            <InfoBox
                                title="Image"
                                value={
                                    device.image_mode ===
                                        "custom"
                                        ? "Custom Photo"
                                        : device.image_mode ===
                                            "builtin"
                                            ? "Built-in Image"
                                            : "Automatic"
                                }
                            />


                            <InfoBox
                                title="Access"
                                value={
                                    device.is_primary_owner
                                        ? "Primary Owner"
                                        : device.access_role ===
                                            "owner"
                                            ? "Owner"
                                            : "Viewer"
                                }
                            />

                        </div>

                        {confirmingDelete && (
                            <div className="mt-4 rounded-[12px] border border-[#F1C6C6] bg-[#FFF7F7] p-4">
                                <p className="text-[13px] font-semibold text-[#8B2020]">
                                    {device.is_primary_owner
                                        ? `Delete & release "${device.name}" for adoption?`
                                        : `Remove "${device.name}" from your account?`}
                                </p>
                                <p className="mt-1.5 text-[12px] leading-5 text-[#664141]">
                                    {device.is_primary_owner
                                        ? `This removes ownership from your account and re-enables pairing so another user can register this SmartGuard using Device ID ${device.pairing_id ?? device.device_code} and its Pairing Code to become the new Primary Owner. Historical readings, hardware API credentials, and any existing non-owner Viewers' read access remain intact.`
                                        : "Only your account's access to this device will be removed. The device owner and other viewers will not be affected."}
                                </p>

                                {errorMessage ? (
                                    <p className="mt-2 text-[12px] font-medium text-[#A12A2A]">
                                        {errorMessage}
                                    </p>
                                ) : null}

                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={deletingDevice}
                                        onClick={() => void handleDeleteDevice()}
                                        className="inline-flex h-9 items-center justify-center gap-2 rounded-[9px] bg-[#C53030] px-4 text-[12px] font-semibold text-white transition hover:bg-[#9B2C2C] disabled:opacity-60"
                                    >
                                        {deletingDevice ? (
                                            <Loader2 className="size-4 animate-spin" />
                                        ) : (
                                            <Trash2 className="size-4" />
                                        )}
                                        <span>
                                            {deletingDevice
                                                ? "Removing..."
                                                : device.is_primary_owner
                                                    ? "Confirm Delete & Release"
                                                    : "Confirm Leave Device"}
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        disabled={deletingDevice}
                                        onClick={() => {
                                            setConfirmingDelete(false);
                                            setErrorMessage("");
                                        }}
                                        className="inline-flex h-9 items-center justify-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-white px-4 text-[12px] font-semibold text-[#33413C] hover:bg-[#F7F9F8] disabled:opacity-60"
                                    >
                                        <X className="size-4" />
                                        <span>Cancel</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {showAccessManager && (
                            <DeviceAccessManager
                                deviceId={device.id}
                                deviceName={device.name}
                                isOwner={isOwner}
                                isPrimaryOwner={device.is_primary_owner}
                                onClose={() => setShowAccessManager(false)}
                            />
                        )}
                    </>

                ) : (

                    <div className="space-y-5">

                        {/* IMAGE PREVIEW */}

                        <div>

                            <label className="mb-2 block text-[12px] font-semibold text-[#33413C]">
                                Appliance Image
                            </label>


                            <div className="flex flex-col gap-4 rounded-[14px] border border-[#D9E1DE] bg-[#F9FBFA] p-4 sm:flex-row sm:items-center">

                                <div className="size-28 shrink-0 overflow-hidden rounded-[12px] border border-[#D9E1DE] bg-white">

                                    <img
                                        src={
                                            displayedImageUrl
                                        }
                                        alt="Appliance preview"
                                        className="size-full object-cover"
                                    />

                                </div>


                                <div className="min-w-0 flex-1">

                                    <p className="text-[13px] font-semibold text-[#17211D]">
                                        {
                                            imageMode ===
                                                "custom"
                                                ? "Custom Appliance Photo"
                                                : getApplianceLabel(
                                                    selectedBuiltinKey,
                                                )
                                        }
                                    </p>


                                    <p className="mt-1 text-[11px] leading-5 text-[#82938C]">
                                        Automatic mode selects an image from the device name. You can also choose a built-in appliance or upload your own photo.
                                    </p>

                                </div>

                            </div>

                        </div>


                        {/* NAME */}

                        <div>

                            <label className="mb-2 block text-[12px] font-semibold text-[#33413C]">
                                Device Name
                            </label>


                            <input
                                value={
                                    name
                                }
                                onChange={(
                                    event,
                                ) =>
                                    setName(
                                        event
                                            .target
                                            .value,
                                    )
                                }
                                maxLength={
                                    80
                                }
                                className="h-11 w-full rounded-[10px] border border-[#D9E1DE] px-3.5 text-[13px] text-[#17211D] outline-none focus:border-[#007A58]"
                            />

                        </div>


                        {/* LOCATION */}

                        <div>

                            <label className="mb-2 block text-[12px] font-semibold text-[#33413C]">
                                Location
                            </label>


                            <div className="relative">

                                <MapPin className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#82938C]" />


                                <input
                                    value={
                                        location
                                    }
                                    onChange={(
                                        event,
                                    ) =>
                                        setLocation(
                                            event
                                                .target
                                                .value,
                                        )
                                    }
                                    maxLength={
                                        120
                                    }
                                    placeholder="Kitchen, Bedroom, Living Room..."
                                    className="h-11 w-full rounded-[10px] border border-[#D9E1DE] pl-10 pr-3.5 text-[13px] text-[#17211D] outline-none focus:border-[#007A58]"
                                />

                            </div>

                        </div>


                        {/* IMAGE MODE */}

                        <div>

                            <label className="mb-2 block text-[12px] font-semibold text-[#33413C]">
                                Image Source
                            </label>


                            <select
                                value={
                                    imageMode
                                }
                                onChange={(
                                    event,
                                ) => {

                                    const nextMode =
                                        event
                                            .target
                                            .value as
                                        "auto" |
                                        "builtin" |
                                        "custom";


                                    setImageMode(
                                        nextMode,
                                    );


                                    if (
                                        nextMode ===
                                        "auto"
                                    ) {

                                        setImageKey(
                                            automaticKey,
                                        );

                                    }

                                }}
                                className="h-11 w-full rounded-[10px] border border-[#D9E1DE] bg-white px-3.5 text-[13px] text-[#17211D] outline-none focus:border-[#007A58]"
                            >

                                <option value="auto">
                                    Automatic — detect from device name
                                </option>

                                <option value="builtin">
                                    Choose built-in appliance image
                                </option>


                                {device.custom_image_path ||
                                    customImageUrl ? (

                                    <option value="custom">
                                        Use uploaded custom photo
                                    </option>

                                ) : null}

                            </select>

                        </div>


                        {/* BUILT-IN SELECTOR */}

                        {imageMode ===
                            "builtin" ? (

                            <div>

                                <label className="mb-2 block text-[12px] font-semibold text-[#33413C]">
                                    Built-in Appliance
                                </label>


                                <select
                                    value={
                                        imageKey
                                    }
                                    onChange={(
                                        event,
                                    ) =>
                                        setImageKey(
                                            event
                                                .target
                                                .value,
                                        )
                                    }
                                    className="h-11 w-full rounded-[10px] border border-[#D9E1DE] bg-white px-3.5 text-[13px] text-[#17211D] outline-none focus:border-[#007A58]"
                                >

                                    {APPLIANCE_OPTIONS.map(
                                        (
                                            option,
                                        ) => (

                                            <option
                                                key={
                                                    option.key
                                                }
                                                value={
                                                    option.key
                                                }
                                            >
                                                {
                                                    option.label
                                                }
                                            </option>

                                        ),
                                    )}

                                </select>

                            </div>

                        ) : null}


                        {/* CUSTOM IMAGE */}

                        <div>

                            <label className="mb-2 block text-[12px] font-semibold text-[#33413C]">
                                Custom Photo
                            </label>


                            <input
                                ref={
                                    fileInputRef
                                }
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={
                                    handleImageSelected
                                }
                            />


                            <div className="flex flex-col gap-2 sm:flex-row">

                                <button
                                    type="button"
                                    disabled={
                                        uploading ||
                                        deletingImage
                                    }
                                    onClick={() =>
                                        fileInputRef
                                            .current
                                            ?.click()
                                    }
                                    className="inline-flex h-10 items-center justify-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-white px-4 text-[12px] font-semibold text-[#33413C] hover:bg-[#F7F9F8] disabled:opacity-60"
                                >

                                    {uploading ? (

                                        <Loader2 className="size-4 animate-spin" />

                                    ) : (

                                        <Upload className="size-4" />

                                    )}

                                    {
                                        customImageUrl
                                            ? "Replace Photo"
                                            : "Upload Photo"
                                    }

                                </button>


                                {device.custom_image_path ||
                                    customImageUrl ? (

                                    <button
                                        type="button"
                                        disabled={
                                            uploading ||
                                            deletingImage
                                        }
                                        onClick={
                                            removeCustomImage
                                        }
                                        className="inline-flex h-10 items-center justify-center gap-2 rounded-[9px] border border-[#F1C6C6] bg-white px-4 text-[12px] font-semibold text-[#8B2020] hover:bg-[#FFF6F6] disabled:opacity-60"
                                    >

                                        {deletingImage ? (

                                            <Loader2 className="size-4 animate-spin" />

                                        ) : (

                                            <Trash2 className="size-4" />

                                        )}

                                        Remove Custom Photo

                                    </button>

                                ) : null}

                            </div>


                            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#82938C]">

                                <ImageIcon className="size-3.5" />

                                JPG, PNG, or WebP. Maximum 4 MB.

                            </p>

                        </div>


                        {/* ERRORS */}

                        {errorMessage ? (

                            <div className="rounded-[10px] border border-[#F1C6C6] bg-[#FFF6F6] px-4 py-3 text-[12px] leading-5 text-[#8B2020]">
                                {
                                    errorMessage
                                }
                            </div>

                        ) : null}


                        {/* ACTIONS */}

                        <div className="flex flex-col gap-2 sm:flex-row">

                            <button
                                type="button"
                                disabled={
                                    saving ||
                                    uploading ||
                                    deletingImage
                                }
                                onClick={
                                    saveChanges
                                }
                                className="inline-flex h-10 items-center justify-center gap-2 rounded-[9px] bg-[#007A58] px-4 text-[12px] font-semibold text-white hover:bg-[#00694C] disabled:opacity-60"
                            >

                                {saving ? (

                                    <Loader2 className="size-4 animate-spin" />

                                ) : (

                                    <Save className="size-4" />

                                )}

                                Save Changes

                            </button>


                            <button
                                type="button"
                                disabled={
                                    saving ||
                                    uploading ||
                                    deletingImage
                                }
                                onClick={
                                    cancelEditing
                                }
                                className="inline-flex h-10 items-center justify-center gap-2 rounded-[9px] border border-[#D9E1DE] bg-white px-4 text-[12px] font-semibold text-[#33413C] hover:bg-[#F7F9F8]"
                            >

                                <X className="size-4" />

                                Cancel

                            </button>

                        </div>

                    </div>

                )}


                {/* SUCCESS */}

                {successMessage ? (

                    <div className="mt-4 flex items-center gap-2 rounded-[10px] border border-[#A7E4CF] bg-[#ECFDF7] px-4 py-3 text-[12px] text-[#00664A]">

                        <CheckCircle2 className="size-4" />

                        {
                            successMessage
                        }

                    </div>

                ) : null}


                {!isOwner ? (

                    <p className="mt-4 text-[11px] leading-5 text-[#82938C]">
                        Viewer access is read-only. An Owner must make changes to this device.
                    </p>

                ) : null}

            </div>

        </section>
    );

}


function InfoBox({
    title,
    value,
}: {
    title:
    string;

    value:
    string;
}) {

    return (
        <div className="rounded-[10px] border border-[#E4EAE7] bg-[#F9FBFA] px-4 py-3">

            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#82938C]">
                {
                    title
                }
            </p>


            <p className="mt-1 text-[13px] font-semibold text-[#33413C]">
                {
                    value
                }
            </p>

        </div>
    );

}